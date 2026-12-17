import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import {
  StepFailure,
  publicRecoveryValue,
  protectedRecoveryValue,
  recoveryPositional,
  makeOperationResolution,
  type JobStepArtifact,
  type OperationResolution,
  type ResolvedUnit,
} from "@agentxm/workspace-kernel/operations";
import type { NativeLocationOutcome } from "@agentxm/workspace-kernel/locations";

import { PlanResolutionResultSchema, toPlanResolutionResult } from "./operation-output.js";

const unit = (
  id: string,
  state: ResolvedUnit["state"],
  over?: Partial<ResolvedUnit>,
): ResolvedUnit =>
  ({
    id,
    label: id,
    state,
    ...over,
  }) satisfies ResolvedUnit;

const resolution = (
  over: Partial<Parameters<typeof makeOperationResolution>[0]> & {
    readonly units?: ReadonlyArray<ResolvedUnit>;
  },
): OperationResolution =>
  makeOperationResolution({
    name: "Update skills",
    description: Option.none(),
    mode: "apply",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: [],
    ...over,
  });

describe("toPlanResolutionResult", () => {
  const nativeLocation = {
    scope: "project",
    address: {
      kind: "key-path",
      path: "/workspace/native.json",
      keys: ["mcpServers", "context#one"],
    },
    aliases: ["/workspace/.mcp.json"],
    configuredConsumers: ["claude-code"],
    potentialReaders: ["unconfigured-reader"],
    policyReasons: [],
    ownership: "owned",
    proof: "managed-mcp-entry",
    state: "created",
    mechanism: "structured-entry",
    availability: [
      { agentId: "claude-code", state: "unverified", reason: "Native selection is not observable" },
    ],
  } satisfies NativeLocationOutcome;

  it.each(["created", "updated", "removed"] as const)("counts shared %s units once", (state) => {
    const artifact = (locations: ReadonlyArray<NativeLocationOutcome>): JobStepArtifact => ({
      path: "native.json",
      scope: "project",
      change: "updated",
      nativeLocations: locations,
    });
    const result = Schema.decodeUnknownSync(PlanResolutionResultSchema)(
      toPlanResolutionResult(
        resolution({
          units: [
            unit("first", "committed", { artifact: artifact([{ ...nativeLocation, state }]) }),
            unit("second", "committed", {
              artifact: artifact([
                {
                  ...nativeLocation,
                  state,
                  aliases: ["/workspace/.cursor/mcp.json"],
                  configuredConsumers: ["cursor"],
                },
              ]),
            }),
            unit("other-key", "committed", {
              artifact: artifact([
                {
                  ...nativeLocation,
                  address: { ...nativeLocation.address, keys: ["mcpServers", "other"] },
                  state: "retained",
                  reason: "A remaining route still requires this entry",
                },
              ]),
            }),
          ],
        }),
      ),
    );
    expect(result.nativeLocationCounts).toEqual({
      units: 2,
      physicalLocations: 1,
      configuredConsumers: 2,
      changed: 1,
      retained: 1,
      blocked: 0,
      unverified: 0,
    });
    for (const item of result.units) {
      for (const id of item.artifact?.nativeLocationRefs ?? [])
        expect(result.nativeLocations.some((record) => record.id === id)).toBe(true);
    }
  });

  it("does not claim planned native changes after a failed unit", () => {
    const result = toPlanResolutionResult(
      resolution({
        units: [
          unit("native", "failed", {
            artifact: {
              path: "native.json",
              scope: "project",
              change: "created",
              nativeLocations: [nativeLocation],
            },
          }),
        ],
      }),
    );
    expect(result.nativeLocationCounts.changed).toBe(0);
    const nativeRef = result.units[0]?.artifact?.nativeLocationRefs?.[0];
    expect(result.nativeLocations.find(({ id }) => id === nativeRef)?.state).toBe("unverified");
  });

  it("renders nested recovery and escape actions without exposing internal invocation data", () => {
    const invocation = {
      command: ["install"],
      arguments: [recoveryPositional(publicRecoveryValue("review notes"))],
    };
    const protectedAction = {
      description: "Retry with protected input",
      invocation: { ...invocation, arguments: [recoveryPositional(protectedRecoveryValue())] },
    };
    const blocking = {
      class: "approval-required",
      subject: "install",
      phase: "confirmation",
      detail: "Approve the selected package",
      escape: protectedAction,
    } as const;
    const result = toPlanResolutionResult(
      resolution({
        blocking,
        units: [unit("review", "blocked", { blocking })],
        recovery: {
          retained: [],
          entries: [],
          actions: [{ description: "Retry", invocation }, protectedAction],
        },
      }),
    );
    expect(result.recovery?.actions).toEqual([
      { description: "Retry", cmd: "axm install 'review notes'" },
      { description: "Retry with protected input" },
    ]);
    expect(result.blocking?.escape).toEqual({ description: "Retry with protected input" });
    expect(result.units[0]?.blocking?.escape).toEqual({
      description: "Retry with protected input",
    });
    expect(JSON.stringify(result)).not.toContain('"invocation"');
    expect(() => Schema.decodeUnknownSync(PlanResolutionResultSchema)(result)).not.toThrow();
  });

  it("addresses every nested escape and recovery to the same selected workspace", () => {
    const escape = { description: "Inspect", invocation: { command: ["list"], arguments: [] } };
    const blocking = {
      class: "approval-required",
      subject: "install",
      phase: "confirmation",
      detail: "Review the selected package",
      escape,
    } as const;
    const result = toPlanResolutionResult(
      resolution({
        blocking,
        units: [unit("review", "blocked", { blocking })],
        recovery: { retained: [], entries: [], actions: [escape] },
      }),
      { workspace: { scope: "user", routes: () => true, directory: "other project" } },
    );
    const command = "axm list --directory 'other project' --scope user";
    expect(result.blocking?.escape?.cmd).toBe(command);
    expect(result.units[0]?.blocking?.escape?.cmd).toBe(command);
    expect(result.recovery?.actions[0]?.cmd).toBe(command);
  });

  it("keeps precise preserved-original recovery addresses", () => {
    const entries = [
      {
        originalPath: "/workspace/native.json",
        recoveryPath: "/workspace/.axm-retired-id/native.json",
        kind: "retired-entry",
      },
    ] as const;
    const result = Schema.decodeUnknownSync(PlanResolutionResultSchema)(
      toPlanResolutionResult(resolution({ recovery: { retained: [], entries, actions: [] } })),
    );
    expect(result.recovery?.entries).toEqual(entries);
  });

  it("redacts credential-bearing locators in source-switch evidence", () => {
    const sourceSwitch = {
      before: {
        family: "git" as const,
        locator: "https://person:secret@example.com/review.git",
        resolution: "commit abc; tree def",
        treeIntegrity: "sha256-tree-v2:before",
      },
      after: {
        family: "registry" as const,
        locator: "https://person:secret@registry.example.com/",
        resolution: "version 1.0.0",
        treeIntegrity: "sha256-tree-v2:after",
      },
      content: "changed" as const,
      dependencies: {
        effect: "not-applicable" as const,
        added: [],
        removed: [],
        changed: [],
      },
      projections: { effect: "reconcile" as const, detail: "Reconcile projections" },
      guarantees: { gained: ["publisher epoch", "yank filtering"], lost: [] },
      packMembers: [
        {
          member: "@acme/skills/review",
          disposition: "source-changed" as const,
          before: {
            family: "git" as const,
            locator: "https://person:secret@example.com/review.git",
            resolution: "commit abc; tree def",
          },
          after: {
            family: "registry" as const,
            locator: "https://person:secret@registry.example.com/",
            resolution: "version 1.0.0",
          },
        },
      ],
    };
    const value = resolution({
      mode: "preview",
      units: [
        unit("review", "ready", {
          artifact: {
            path: "agent_extensions/registry.agentxm.ai/@acme/skills/review",
            scope: "project",
            change: "updated",
            sourceSwitch,
          },
        }),
      ],
    });

    const encoded = JSON.parse(JSON.stringify(toPlanResolutionResult(value)));
    const result = Schema.decodeUnknownSync(PlanResolutionResultSchema)(encoded);
    expect(result.units[0]?.artifact?.sourceSwitch).toMatchObject({
      before: { family: "git", locator: "https://person:[REDACTED]@example.com/review.git" },
      after: {
        family: "registry",
        locator: "https://person:[REDACTED]@registry.example.com/",
      },
      packMembers: [
        {
          before: { locator: "https://person:[REDACTED]@example.com/review.git" },
          after: { locator: "https://person:[REDACTED]@registry.example.com/" },
        },
      ],
    });
  });

  it("preserves structured transition facts and redacts their locators without parsing labels", () => {
    const value = resolution({
      units: [
        unit("review", "committed", {
          label: "A display label without transition facts",
          transitions: [
            {
              type: "skill",
              name: "review",
              previous: {
                source: {
                  kind: "registry",
                  identity: "@acme/skills/review",
                  locator: "https://person:SENTINEL_PRIOR@registry.example.com/",
                },
                version: "2.0.0",
              },
              proposed: {
                source: {
                  kind: "registry",
                  identity: "@acme/skills/review",
                  locator: "https://person:SENTINEL_NEXT@registry.example.com/",
                },
                version: "1.0.0",
              },
              observedReason: "missing",
              downgrade: true,
            },
          ],
          artifact: {
            path: "skills/review",
            scope: "project",
            change: "updated",
            source: {
              type: "git",
              origin: "https://person:SENTINEL_SOURCE@example.com/review.git",
              ref: "token=SENTINEL_REF",
            },
          },
        }),
      ],
    });
    const result = Schema.decodeUnknownSync(PlanResolutionResultSchema)(
      toPlanResolutionResult(value),
    );
    expect(result.units[0]?.transitions?.[0]).toMatchObject({
      previous: { version: "2.0.0" },
      proposed: { version: "1.0.0" },
      observedReason: "missing",
      downgrade: true,
    });
    expect(result.units[0]?.artifact?.source).toBeDefined();
    expect(JSON.stringify(result)).not.toMatch(/SENTINEL_(PRIOR|NEXT|SOURCE|REF)/);
  });

  it("C-06: atomicity carries declared and applied classes and unit dispositions appear", () => {
    const value = resolution({
      atomicity: { declared: "closure-atomic", applied: "non-rollbackable" },
      units: [unit("a", "committed"), unit("b", "failed", { disposition: "retained" })],
      failure: new StepFailure({ category: "internal", detail: "restoration failed" }),
    });

    const result = toPlanResolutionResult(value);

    expect(result.atomicity).toEqual({
      declared: "closure-atomic",
      applied: "non-rollbackable",
    });
    expect(result.units).toEqual([
      { id: "a", label: "a", state: "committed" },
      { id: "b", label: "b", state: "failed", disposition: "retained" },
    ]);
  });

  it("redacts credential material in unit warnings and artifact paths", () => {
    const artifact: JobStepArtifact = {
      path: "https://cdn.example/skills/quality?token=abc12345",
      scope: "project",
      change: "created",
      targets: [
        { path: "https://cdn.example/skills/quality?token=abc12345", change: "created" },
        { path: "https://mirror.example/skills/quality?token=abc12345", change: "created" },
      ],
    };
    const value = resolution({
      units: [
        unit("quality", "committed", {
          warnings: ["authorized via Bearer abc12345"],
          artifact,
        }),
      ],
    });

    const [projected] = toPlanResolutionResult(value).units;

    expect(projected?.warnings).toEqual(["authorized via Bearer [REDACTED]"]);
    expect(projected?.artifact?.path).toBe("https://cdn.example/skills/quality?token=[REDACTED]");
    expect(projected?.artifact?.targets).toEqual([
      { path: "https://mirror.example/skills/quality?token=[REDACTED]", change: "created" },
    ]);
  });

  it("redacts credential material in blocking detail", () => {
    const blocked = resolution({
      blocking: {
        class: "external-blocked",
        subject: "registry",
        phase: "apply",
        detail: "registry refused Bearer abc12345",
      },
    });

    expect(toPlanResolutionResult(blocked).blocking?.detail).toBe(
      "registry refused Bearer [REDACTED]",
    );
  });
});
