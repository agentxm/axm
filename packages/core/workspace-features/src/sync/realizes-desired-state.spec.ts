import * as Schema from "effect/Schema";
import {
  emitLockfileToml,
  LockfileSchema,
  parseLockfileToml,
} from "@agentxm/workspace-kernel/workspace-state";
import { extensionTypeToPlural } from "@agentxm/extension-model/unstable/extensions";
import { fileRegistryPackagePath } from "../testing/install-world.js";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  countUnitStates,
  deriveOperationOutcome,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import * as Option from "effect/Option";

import { SubagentManager } from "@agentxm/workspace-kernel/materialization";
import { LockfileReader } from "@agentxm/workspace-kernel/workspace-state";
import { defineSpecification } from "@agentxm/specification-metadata";

import {
  applySync,
  applySyncAcceptingExecutionChanges,
  syncRequest,
  expectResolved,
  makeSyncFixture,
  makeFileRegistry,
  type SyncFixture,
} from "../testing/sync-fixture.js";
import { writeLocalSkillPackage } from "../testing/local-packages.js";

export const specification = defineSpecification({
  requirement: "cli/sync/realizes-desired-state",
  title: "Sync realizes desired additions and removes what desired state no longer includes",
  statement:
    "Sync shall realize desired installations and activation within all types or the union of explicitly selected types without duplicates, accepting a first resolution when absent and restoring missing content only from its accepted identity, shall remove unreachable accepted records, verified acquired installations and obsolete owned file outputs when reachability and ownership are established, retain native MCP and Hook registrations after lost reachability, and retain canonical content and accepted source integrity while native registrations reference its code, preserving authored and unowned content, shall keep the owned outputs of every desired extension whose own closure is blocked in a run that commits others, and shall report convergence only when every required postcondition in its scope is satisfied. A missing bundled AXM skill shall block sync with a scoped bundled install recovery instead of resolving an authored workspace source.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "agent-interoperability"],
  boundaryRationale:
    "Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/sync/preserves-configuration-and-resolutions"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const SKILL = "code-review";
const CANONICAL = `agent_extensions/_local/project/vendor/${SKILL}/src/SKILL.md`;
const CLAUDE_PROJECTION = `.claude/skills/${SKILL}`;
const UNIVERSAL_PROJECTION = `.agents/skills/${SKILL}`;

describe("Sync realizes desired workspace state", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect("directs a missing embedded skill to its bundled installer", () => {
    const workspace = makeSyncFixture({
      settings: {
        agents: ["claude-code"],
        skills: { axm: { source: "workspace", origin: "bundled" } },
      },
    });
    cleanups.push(workspace.cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          const refusal = yield* applySync().pipe(Effect.flip);
          expect(refusal).toMatchObject({
            title: "Cannot sync workspace",
            detail: expect.stringContaining("bundled AXM skill"),
            suggestions: [
              expect.objectContaining({
                invocation: expect.objectContaining({ command: ["skills", "install"] }),
              }),
            ],
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  // Allow for the three complete native sync passes in this journey.
  it.effect(
    "realizes and cleans up the selected type union while preserving other types",
    () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill("review", [{ version: "1.0.0", body: "Review." }]);
      registry.writeSubagent("planner", [{ version: "1.0.0", body: "Plan." }]);
      registry.writeRule("quality", [{ version: "1.0.0", body: "Quality." }]);
      const base = { owner: "@acme", agents: ["claude-code"], sources: [registry.source] };
      const workspace = makeSyncFixture({
        settings: {
          ...base,
          skills: { review: "test:@acme/skills/review@^1.0.0" },
          subagents: { planner: "test:@acme/subagents/planner@^1.0.0" },
          rules: { quality: "test:@acme/rules/quality@^1.0.0" },
        },
      });
      cleanups.push(workspace.cleanup);
      const selected = syncRequest({ types: ["skill", "subagent", "skill"] });
      const skillPath = fileRegistryPackagePath(registry, "skills", "review");
      const subagentPath = fileRegistryPackagePath(registry, "subagents", "planner");
      const rulePath = fileRegistryPackagePath(registry, "rules", "quality");
      return workspace
        .provide(
          Effect.gen(function* () {
            const first = expectResolved(yield* applySync(selected));
            expect(deriveOperationOutcome(first), JSON.stringify(first)).toBe("applied");
            expect(workspace.exists(skillPath)).toBe(true);
            expect(workspace.exists(subagentPath)).toBe(true);
            expect(workspace.exists(rulePath)).toBe(false);
            yield* applySync(syncRequest({ types: ["rule"] }));
            const ruleBytes = workspace.readFile(`${rulePath}/src/RULE.md`);
            workspace.writeSettings(base);
            const cleanup = expectResolved(yield* applySync(selected));
            expect(deriveOperationOutcome(cleanup), JSON.stringify(cleanup)).toBe("applied");
            expect(workspace.exists(skillPath)).toBe(false);
            expect(workspace.exists(subagentPath)).toBe(false);
            expect(workspace.readFile(`${rulePath}/src/RULE.md`)).toBe(ruleBytes);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
    { timeout: 40_000 },
  );

  it.effect.each([false, true])(
    "refuses false native success for first Subagent sync (Pack closure: %s)",
    (pack) => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSubagent("planner", [{ version: "1.0.0", body: "Plan carefully." }]);
      registry.writePack("planning", [
        { version: "1.0.0", dependencies: { "@acme/subagents/planner": "^1.0.0" } },
      ]);
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          defaultRegistry: "test",
          sources: [registry.source],
          ...(pack
            ? { packs: { planning: "test:@acme/packs/planning" } }
            : { subagents: { planner: "test:@acme/subagents/planner" } }),
        },
      });
      cleanups.push(workspace.cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            const manager = yield* SubagentManager;
            let removed = false;
            const result = yield* applySync().pipe(
              Effect.provideService(SubagentManager, {
                ...manager,
                materializeInstall: (args) =>
                  manager.materializeInstall(args).pipe(
                    Effect.tap(() =>
                      Effect.sync(() => {
                        expect(workspace.exists(".claude/agents/planner.md")).toBe(true);
                        workspace.remove(".claude/agents/planner.md");
                        removed = true;
                      }),
                    ),
                  ),
              }),
            );
            expect(removed).toBe(true);
            expect(deriveOperationOutcome(expectResolved(result))).not.toBe("applied");
            expect(workspace.exists(".claude/agents/planner.md")).toBe(false);
            expect(
              workspace.exists(fileRegistryPackagePath(registry, "subagents", "planner")),
            ).toBe(false);
            expect(workspace.readFile("axm.lock")).not.toContain("subagents/planner");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  // One row per kind adapter; the disabled skill row carries activation, and
  // the enabled Hook and MCP rows carry retained native registrations. A
  // disabled Hook registers nothing natively, so it retires at once.
  for (const [type, enabled] of [
    ["skill", false],
    ["rule", true],
    ["hook", true],
    ["hook", false],
    ["knowledge", true],
    ["mcp-server", true],
    ["pack", true],
  ] as const) {
    it.effect(
      `realizes ${enabled ? "enabled" : "disabled"} ${type} and retires its unreachable acquisition`,
      () => {
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        const name = "review";
        const versions = [{ version: "1.0.0", body: "Review." }];
        switch (type) {
          case "skill":
            registry.writeSkill(name, versions);
            break;
          case "rule":
            registry.writeRule(name, versions);
            break;
          case "hook":
            registry.writeHook(name, versions);
            break;
          case "knowledge":
            registry.writeKnowledge(name, versions);
            break;
          case "mcp-server":
            registry.writeMcp(name, versions);
            break;
          case "pack":
            registry.writePack(name, [{ version: "1.0.0", dependencies: {} }]);
            break;
        }
        const segment =
          type === "mcp-server" ? "mcps" : type === "knowledge" ? "knowledge" : `${type}s`;
        const settingsKey = type === "mcp-server" ? "mcpServers" : segment;
        const settings = { owner: "@acme", agents: ["claude-code"], sources: [registry.source] };
        const workspace = makeSyncFixture({
          settings: {
            ...settings,
            [settingsKey]: {
              [name]: {
                source: `test:@acme/${segment}/${name}@^1.0.0`,
                enabled,
                ...(type === "mcp-server"
                  ? {
                      distribution: {
                        kind: "package",
                        registryType: "npm",
                        identifier: `@acme/${name}`,
                        transport: "stdio",
                      },
                    }
                  : {}),
              },
            },
          },
        });
        cleanups.push(workspace.cleanup);
        return workspace
          .provide(
            Effect.gen(function* () {
              const first = expectResolved(yield* applySyncAcceptingExecutionChanges());
              expect(deriveOperationOutcome(first), JSON.stringify(first)).toBe("applied");
              const canonical = fileRegistryPackagePath(
                registry,
                extensionTypeToPlural[type],
                name,
              );
              expect(workspace.exists(canonical)).toBe(true);
              if (!enabled) expect(workspace.exists(`.claude/skills/${name}`)).toBe(false);
              const retainedNative =
                enabled && (type === "hook" || type === "mcp-server")
                  ? {
                      file: type === "hook" ? ".claude/settings.json" : ".mcp.json",
                      raw: workspace.readFile(
                        type === "hook" ? ".claude/settings.json" : ".mcp.json",
                      ),
                    }
                  : undefined;
              workspace.writeSettings(settings);
              if (type === "hook" && enabled) {
                expect((yield* applySync())._tag).toBe("AlreadyReconciled");
                expect(workspace.exists(canonical)).toBe(true);
                expect(workspace.readFile("axm.lock")).toMatch(/^review = /mu);
                expect(workspace.readFile(".claude/settings.json")).toBe(retainedNative?.raw);
                // A bounded manual cleanup of the sole fixture registration releases its code.
                workspace.writeFile(".claude/settings.json", "{}\n");
              }
              const retired = expectResolved(yield* applySync());
              expect(deriveOperationOutcome(retired)).toBe("applied");
              expect(workspace.exists(canonical)).toBe(false);
              if (type === "mcp-server" && retainedNative !== undefined)
                expect(workspace.readFile(retainedNative.file)).toBe(retainedNative.raw);
              expect(workspace.readFile("axm.lock")).not.toMatch(/^review = /mu);
              expect((yield* applySync())._tag).toBe("AlreadyReconciled");
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      },
    );
  }

  it.effect(
    "commits an independent ready extension while a conflicting accepted extension stays blocked",
    () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill("retained", [{ version: "1.0.0", body: "Retained." }]);
      registry.writeSkill("ready", [{ version: "1.0.0", body: "Ready." }]);
      const base = { owner: "@acme", agents: ["claude-code"], sources: [registry.source] };
      const workspace = makeSyncFixture({
        settings: {
          ...base,
          skills: {
            retained: "test:@acme/skills/retained@^1.0.0",
          },
        },
      });
      cleanups.push(workspace.cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            const retained = workspace.readFile(
              `${fileRegistryPackagePath(registry, "skills", "retained")}/src/SKILL.md`,
            );
            workspace.writeSettings({
              ...base,
              skills: {
                retained: "test:@acme/skills/retained@^2.0.0",
                ready: "test:@acme/skills/ready@^1.0.0",
              },
            });
            const settings = workspace.readFile("axm.json");
            const result = expectResolved(yield* applySync());
            expect(deriveOperationOutcome(result)).not.toBe("applied");
            expect(JSON.stringify(result)).toContain("accepted-resolution-incompatible");
            expect(
              workspace.exists(
                `${fileRegistryPackagePath(registry, "skills", "ready")}/src/SKILL.md`,
              ),
            ).toBe(true);
            expect(
              workspace.readFile(
                `${fileRegistryPackagePath(registry, "skills", "retained")}/src/SKILL.md`,
              ),
            ).toBe(retained);
            expect(workspace.readFile("axm.json")).toBe(settings);
            const refusal = yield* applySync().pipe(Effect.flip);
            expect(refusal).toBeInstanceOf(OperationRefused);
            if (refusal instanceof OperationRefused)
              expect(refusal.detail).toContain("accepted-resolution-incompatible");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect(
    "keeps the native entry of a Pack-supplied MCP server whose closure is blocked while another commits",
    () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeMcp("context", [{ version: "1.0.0" }]);
      registry.writeSkill("ready", [{ version: "1.0.0", body: "Ready." }]);
      registry.writePack("toolkit", [
        { version: "1.0.0", dependencies: { "@acme/mcps/context": "^1.0.0" } },
      ]);
      const base = {
        owner: "@acme",
        agents: ["claude-code"],
        sources: [registry.source],
        packs: { toolkit: "test:@acme/packs/toolkit@^1.0.0" },
        mcpServers: {
          context: {
            distribution: {
              kind: "package",
              registryType: "npm",
              identifier: "@acme/context",
              transport: "stdio",
            },
          },
        },
      };
      const workspace = makeSyncFixture({ settings: base });
      cleanups.push(workspace.cleanup);
      const nativeHasContext = (): boolean =>
        JSON.stringify(JSON.parse(workspace.readFile(".mcp.json"))).includes('"context"');
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            expect(nativeHasContext()).toBe(true);

            // The member's accepted row is gone and its Registry can no
            // longer serve it, so its closure cannot resolve this run. It is
            // still desired: the Pack still declares it.
            const lock = Schema.decodeUnknownSync(LockfileSchema)(
              parseLockfileToml(workspace.readFile("axm.lock")).document,
            );
            if (typeof lock !== "object" || lock === null || !("mcpServers" in lock)) {
              throw new Error("Expected the lockfile to hold the accepted MCP row");
            }
            const { mcpServers: _accepted, ...withoutMember } = lock;
            void _accepted;
            workspace.writeFile(
              "axm.lock",
              emitLockfileToml(Schema.encodeSync(LockfileSchema)(withoutMember)),
            );
            workspace.remove(fileRegistryPackagePath(registry, "mcps", "context"));
            fs.rmSync(path.join(registry.root, "extensions", "@acme", "mcps"), {
              recursive: true,
              force: true,
            });
            workspace.writeSettings({
              ...base,
              skills: { ready: "test:@acme/skills/ready@^1.0.0" },
            });

            const result = expectResolved(yield* applySync());
            expect(deriveOperationOutcome(result)).not.toBe("applied");
            expect(
              workspace.exists(
                `${fileRegistryPackagePath(registry, "skills", "ready")}/src/SKILL.md`,
              ),
            ).toBe(true);
            expect(nativeHasContext()).toBe(true);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  /** A workspace declaring one local skill it has not yet accepted. */
  const desiredWorkspace = (): SyncFixture => {
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        skills: { [SKILL]: `./vendor/${SKILL}` },
      },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: SKILL });
    return workspace;
  };

  /** The same workspace, already reconciled once. */
  const realizedWorkspace = () =>
    Effect.gen(function* () {
      yield* applySync();
    });

  it.effect(
    "records a first accepted resolution for a desired extension that has none and realizes it",
    () => {
      const workspace = desiredWorkspace();
      return workspace
        .provide(
          Effect.gen(function* () {
            const lockfile = yield* LockfileReader;
            const settingsBefore = JSON.stringify(workspace.readSettings());
            expect(Option.isNone(yield* lockfile.entry("skill", SKILL))).toBe(true);

            yield* applySync();

            const accepted = yield* lockfile.entry("skill", SKILL);
            expect(Option.getOrUndefined(accepted)).toMatchObject({ source: { type: "path" } });
            expect(JSON.stringify(workspace.readSettings())).toBe(settingsBefore);
            expect(workspace.exists(CANONICAL)).toBe(true);
            expect(workspace.exists(CLAUDE_PROJECTION)).toBe(true);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("restores deleted canonical content from the exact accepted identity", () => {
    const workspace = desiredWorkspace();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* realizedWorkspace();
          const lockfile = yield* LockfileReader;
          const sourceContent = workspace.readFile(`vendor/${SKILL}/src/SKILL.md`);
          const acceptedBefore = yield* lockfile.entry("skill", SKILL);
          expect(Option.isSome(acceptedBefore)).toBe(true);
          workspace.remove("agent_extensions");

          yield* applySync();

          expect(workspace.readFile(CANONICAL)).toBe(sourceContent);
          expect(workspace.exists(CLAUDE_PROJECTION)).toBe(true);
          expect(yield* lockfile.entry("skill", SKILL)).toEqual(acceptedBefore);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("restores accepted content and preserves an unproven copy at another address", () => {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    registry.writeSkill(SKILL, [{ version: "1.0.0", body: "Review." }]);
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        sources: [registry.source],
        skills: { [SKILL]: `test:@acme/skills/${SKILL}` },
      },
    });
    cleanups.push(workspace.cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          const initial = expectResolved(yield* applySync());
          expect(deriveOperationOutcome(initial), JSON.stringify(initial)).toBe("applied");
          const canonical = fileRegistryPackagePath(registry, "skills", SKILL);
          const former = `agent_extensions/agentxm/@acme/skills/${SKILL}`;
          fs.mkdirSync(path.dirname(path.join(workspace.root, former)), { recursive: true });
          fs.renameSync(path.join(workspace.root, canonical), path.join(workspace.root, former));

          const repaired = expectResolved(yield* applySync());

          expect(deriveOperationOutcome(repaired)).toBe("applied");
          expect(workspace.exists(canonical)).toBe(true);
          expect(workspace.exists(former)).toBe(true);
          expect((yield* applySync())._tag).toBe("AlreadyReconciled");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("reports an up-to-date workspace once managed state agrees with desired state", () => {
    const workspace = desiredWorkspace();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* realizedWorkspace();
          const canonicalContent = workspace.readFile(CANONICAL);
          workspace.remove(CLAUDE_PROJECTION);
          const resolution = expectResolved(yield* applySync());
          expect(
            workspace.readFile(`${CLAUDE_PROJECTION}/SKILL.md`),
            "restores the deleted agent projection from canonical content",
          ).toBe(canonicalContent);
          expect(deriveOperationOutcome(resolution)).toBe("applied");
          expect(countUnitStates(resolution.units)).toMatchObject({
            committed: 1,
            failed: 0,
            blocked: 0,
          });

          const outcome = yield* applySync();

          expect(outcome._tag).toBe("AlreadyReconciled");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "removes owned projections that desired state no longer includes and then reports a no-op",
    () => {
      const workspace = desiredWorkspace();
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* realizedWorkspace();
            expect(workspace.exists(UNIVERSAL_PROJECTION)).toBe(true);

            workspace.writeSettings({ owner: "@acme", agents: ["claude-code"], skills: {} });
            yield* applySync();

            expect(workspace.exists(UNIVERSAL_PROJECTION)).toBe(false);
            expect((yield* applySync())._tag).toBe("AlreadyReconciled");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
