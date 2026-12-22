import { resolveHookImplementation, resolveHookTargets } from "./resolution.js";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  HookManifestSchema,
  referencedHookPackageFiles,
  requiredHookRuntimeFiles,
} from "./manifest-schema.js";

export const specification = defineSpecification({
  requirement: "extensions/hooks/declare-unambiguous-native-implementations",
  title: "Hook extensions declare explicit native implementations with complete file references",
  statement:
    "A Hook extension shall identify native implementations and bindings uniquely, preserve exact native events and shared behavior, coverage and failure requirements, reference only declared configuration and safe package files, and select an implementation only when target constraints identify it unambiguously while reporting unknown host facts as conditions.",
  class: "functional",
  role: "interface",
  goals: ["agent-interoperability", "trustworthy-distribution"],
  methods: ["example", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const binding = {
  id: "guard",
  event: "PreToolUse",
  matcher: "Write|Edit",
  handler: { type: "command", runtime: "node", entrypoint: "src/guard.mjs" },
};
const implementation = { id: "claude", protocol: "claude-code", bindings: [binding] };
const base = {
  owner: "@acme",
  type: "hook",
  name: "guard",
  version: "1.0.0",
  bindings: {
    guard: { event: "PreToolUse", effects: ["deny-call"], coverage: "matched", onFailure: "host" },
  },
  implementations: [implementation],
};
const decode = Schema.decodeUnknownSync(HookManifestSchema, { onExcessProperty: "error" });
const accepts = (value: unknown) =>
  Result.isSuccess(
    Schema.decodeUnknownResult(HookManifestSchema)(value, { onExcessProperty: "error" }),
  );

describe("Native Hook extension contracts", () => {
  it("preserves the native event, matcher, and combined requirements without translation", () => {
    const parsed = decode(base);
    expect(parsed.implementations[0].bindings[0]).toEqual(binding);
  });

  it.each([
    { ...base, bindings: {} },
    { ...base, bindings: { ...base.bindings, missing: base.bindings.guard } },
    { ...base, bindings: { other: base.bindings.guard } },
    { ...base, bindings: { guard: { ...base.bindings.guard, event: "Stop" } } },
    { ...base, bindings: { guard: { ...base.bindings.guard, effects: [], onFailure: "prevent" } } },
    { ...base, bindings: { guard: { ...base.bindings.guard, event: "native", coverage: "all" } } },
    { ...base, implementations: [] },
    { ...base, implementations: [implementation, implementation] },
    { ...base, implementations: [{ ...implementation, bindings: [binding, binding] }] },
    { ...base, implementations: [{ ...implementation, bindings: [{ ...binding, id: "" }] }] },
    { ...base, implementations: [{ ...implementation, bindings: [{ ...binding, event: "" }] }] },
    {
      ...base,
      implementations: [
        {
          ...implementation,
          bindings: [{ ...binding, handler: { ...binding.handler, type: "http" } }],
        },
      ],
    },
    {
      ...base,
      implementations: [
        {
          ...implementation,
          bindings: [
            { ...binding, handler: { ...binding.handler, args: [{ config: "missing" }] } },
          ],
        },
      ],
    },
    { ...base, fallback: "auto" },
    {
      ...base,
      fixtures: [
        {
          id: "case",
          implementation: "claude",
          binding: "missing",
          input: "fixtures/input.json",
          expect: { exitCode: 0 },
        },
      ],
    },
  ])("rejects incomplete, ambiguous, unsupported, or superseded declarations %#", (input) => {
    expect(accepts(input)).toBe(false);
  });

  it.each([
    "../guard.mjs",
    "src/../guard.mjs",
    "/guard.mjs",
    "C:/guard.mjs",
    "src\\guard.mjs",
    "src//guard.mjs",
    "src/./guard.mjs",
    "src/guard.mjs/",
    "src/guard\u0000.mjs",
  ])("rejects unsafe file reference %s", (entrypoint) => {
    expect(
      accepts({
        ...base,
        implementations: [
          {
            ...implementation,
            bindings: [{ ...binding, handler: { ...binding.handler, entrypoint } }],
          },
        ],
      }),
    ).toBe(false);
  });

  it("enumerates every implementation, shared asset, and fixture input/output once", () => {
    const manifest = decode({
      ...base,
      implementations: [
        implementation,
        {
          id: "codex",
          protocol: "codex",
          bindings: [{ ...binding, handler: { ...binding.handler, entrypoint: "src/codex.mjs" } }],
        },
      ],
      assets: ["src/common.mjs", "src/guard.mjs"],
      fixtures: [
        {
          id: "denied",
          implementation: "claude",
          binding: "guard",
          input: "fixtures/input.json",
          expect: { exitCode: 2, stdout: "fixtures/stdout.json", stderr: "fixtures/stderr.txt" },
        },
      ],
    });
    expect(new Set(referencedHookPackageFiles(manifest))).toEqual(
      new Set([
        "src/common.mjs",
        "src/guard.mjs",
        "src/codex.mjs",
        "fixtures/input.json",
        "fixtures/stdout.json",
        "fixtures/stderr.txt",
      ]),
    );
    expect(referencedHookPackageFiles(manifest)).toHaveLength(6);
    expect(requiredHookRuntimeFiles(manifest)).toEqual([
      "src/common.mjs",
      "src/guard.mjs",
      "src/codex.mjs",
    ]);
  });

  it("reports unknown requirements, rejects mismatches, and never picks a first implementation", () => {
    const constrained = {
      ...implementation,
      requires: {
        scopes: ["user"],
        platforms: ["linux"],
        hostVersion: ">=2.0.0",
        profiles: ["cli"],
      },
    };
    const manifest = decode({ ...base, implementations: [constrained] });
    expect(resolveHookImplementation(manifest, "claude-code", { scope: "user" })).toMatchObject({
      status: "conditional",
      conditions: expect.arrayContaining([
        expect.stringContaining("Platform"),
        expect.stringContaining("version"),
        expect.stringContaining("profile"),
      ]),
    });
    expect(resolveHookImplementation(manifest, "claude-code", { scope: "project" }).status).toBe(
      "unsupported",
    );
    expect(
      resolveHookImplementation(manifest, "claude-code", { scope: "user", platform: "darwin" })
        .status,
    ).toBe("unsupported");
    expect(
      resolveHookImplementation(manifest, "claude-code", {
        scope: "user",
        platform: "linux",
        hostVersion: "2.1.0",
        profile: "cli",
        availableRuntimes: ["node"],
      }).status,
    ).toBe("selected");
    expect(
      resolveHookImplementation(
        decode({
          ...base,
          implementations: [implementation, { ...implementation, id: "alternate" }],
        }),
        "claude-code",
        { scope: "project" },
      ),
    ).toMatchObject({ status: "ambiguous", implementationIds: ["claude", "alternate"] });
  });
  it("selects only implementations whose complete native binding set is representable", () => {
    const incompatible = {
      ...implementation,
      id: "unsupported-event",
      bindings: [{ ...binding, event: "InventedEvent" }],
    };
    expect(
      resolveHookImplementation(
        decode({ ...base, implementations: [incompatible, implementation] }),
        "claude-code",
        { scope: "project" },
      ),
    ).toMatchObject({ status: "conditional", implementationIds: ["claude"] });
    expect(
      resolveHookImplementation(decode(base), "claude-code", {
        scope: "project",
        platform: "linux",
      }),
    ).toMatchObject({ canWrite: true, implementation: { id: "claude" } });
    expect(
      resolveHookImplementation(
        decode({ ...base, implementations: [incompatible] }),
        "claude-code",
        { scope: "project" },
      ),
    ).toMatchObject({ status: "unsupported", reasons: [expect.stringContaining("InventedEvent")] });
    expect(
      resolveHookImplementation(
        decode({ ...base, implementations: [{ ...implementation, protocol: "opencode" }] }),
        "opencode",
        { scope: "user" },
      ),
    ).toMatchObject({ status: "unsupported", reasons: [expect.stringContaining("writer")] });
  });
  it("refuses unsupported local command platforms and known missing interpreters", () => {
    const manifest = decode(base);
    expect(
      resolveHookImplementation(manifest, "claude-code", {
        scope: "project",
        platform: "win32",
      }),
    ).toMatchObject({ status: "unsupported", reasons: [expect.stringContaining("win32")] });
    expect(
      resolveHookImplementation(manifest, "claude-code", {
        scope: "project",
        platform: "linux",
        availableRuntimes: [],
      }),
    ).toMatchObject({ status: "unsupported", reasons: [expect.stringContaining("node")] });
  });

  it("does not advertise a target that cannot uniquely select a variant", () => {
    const duplicate = { ...implementation, id: "duplicate" };
    expect(
      resolveHookTargets(decode({ ...base, implementations: [implementation, duplicate] })),
    ).toEqual([]);
    expect(
      resolveHookTargets(
        decode({
          ...base,
          implementations: [{ ...implementation, requires: { platforms: ["win32"] } }],
        }),
      ),
    ).toEqual([]);
    const platformSplit = decode({
      ...base,
      implementations: [
        { ...implementation, requires: { platforms: ["linux"] } },
        { ...duplicate, requires: { platforms: ["darwin"] } },
      ],
    });
    expect(
      resolveHookTargets(platformSplit)
        .filter(({ scope }) => scope === "project")
        .map(({ implementationId }) => implementationId)
        .sort(),
    ).toEqual(["claude", "duplicate"]);
  });
  it("requires a host version outside the union of competing implementations", () => {
    const variant = (id: string, hostVersion: string) => ({
      ...implementation,
      id,
      requires: { hostVersion },
    });
    const choices = (late: string) =>
      decode({
        ...base,
        implementations: [
          variant("whole", ">=1.0.0 <3.0.0"),
          variant("early", ">=1.0.0 <2.0.0"),
          variant("late", late),
        ],
      });
    expect(resolveHookTargets(choices(">=2.0.0 <3.0.0"))).toEqual([]);
    const gap = choices(">2.0.0 <3.0.0");
    expect(resolveHookTargets(gap).map((route) => route.implementationId)).toEqual([
      "whole",
      "whole",
    ]);
    expect(
      resolveHookImplementation(gap, "claude-code", {
        scope: "project",
        platform: "linux",
        hostVersion: "2.0.0",
      }),
    ).toMatchObject({ canWrite: true, implementation: { id: "whole" } });
    expect(accepts({ ...base, implementations: [variant("empty", ">=2.0.0 <1.0.0")] })).toBe(false);
    const prerelease = decode({
      ...base,
      implementations: [variant("beta", ">=2.0.0-beta <2.0.0"), variant("first", "2.0.0-beta")],
    });
    expect(resolveHookTargets(prerelease).map((route) => route.implementationId)).toEqual([
      "beta",
      "beta",
    ]);
  });

  it("distinguishes interpreter availability and checks each profile for overlap", () => {
    const python = {
      ...implementation,
      id: "python",
      bindings: [{ ...binding, handler: { ...binding.handler, runtime: "python" } }],
    };
    const choices = decode({ ...base, implementations: [implementation, python] });
    expect(resolveHookTargets(choices).filter(({ scope }) => scope === "project")).toHaveLength(2);
    expect(
      resolveHookImplementation(choices, "claude-code", {
        scope: "project",
        platform: "linux",
        availableRuntimes: ["python"],
      }),
    ).toMatchObject({ canWrite: true, implementation: { id: "python" } });
    const profiled = [["x", "y"], ["x"], ["y"]].map((profiles) => ({
      ...implementation,
      id: profiles.join("-"),
      requires: { profiles },
    }));
    expect(resolveHookTargets(decode({ ...base, implementations: profiled }))).toEqual([]);
  });

  it("blocks unresolved competition instead of choosing by declaration order", () => {
    const second = { ...implementation, id: "new", requires: { hostVersion: ">=2.0.0" } };
    const manifest = decode({ ...base, implementations: [implementation, second] });
    const resolve = (hostVersion?: string) =>
      resolveHookImplementation(manifest, "claude-code", {
        scope: "project",
        platform: "linux",
        ...(hostVersion ? { hostVersion } : {}),
      });
    expect(resolve()).toMatchObject({
      status: "conditional",
      canWrite: false,
      implementationIds: ["claude", "new"],
    });
    expect(resolve("1.0.0")).toMatchObject({ canWrite: true, implementation: { id: "claude" } });
    expect(resolve("2.0.0")).toMatchObject({ status: "ambiguous", canWrite: false });
  });
  it("rejects incomplete coverage and unsupported boundaries independently of the command", () => {
    const resolve = (guard: unknown) =>
      resolveHookImplementation(decode({ ...base, bindings: { guard } }), "claude-code", {
        scope: "project",
        platform: "linux",
      });
    expect(resolve({ ...base.bindings.guard, coverage: "all" })).toMatchObject({
      status: "unsupported",
      canWrite: false,
    });
    expect(resolve({ ...base.bindings.guard, event: "Stop", effects: [] })).toMatchObject({
      status: "unsupported",
      canWrite: false,
    });
    expect(resolve({ ...base.bindings.guard, onFailure: "prevent" }).canWrite).toBe(false);
    expect(resolve({ ...base.bindings.guard, effects: ["satisfy-permission"] }).canWrite).toBe(
      false,
    );
    expect(
      resolve({ ...base.bindings.guard, event: "native", effects: ["rewrite-input"] }).canWrite,
    ).toBe(true);
    expect(
      resolveHookImplementation(decode({ ...base, reviewRequired: true }), "claude-code", {
        scope: "project",
        platform: "linux",
      }),
    ).toMatchObject({ canWrite: false, status: "unsupported" });
  });
});
