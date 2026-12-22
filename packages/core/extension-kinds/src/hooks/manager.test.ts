/**
 * Unit tests for HookManager service.
 *
 * Tests cover Claude Code hooks config materialization behavior.
 */

import {
  UNCONSTRAINED_DESIRED_NODE,
  type Settings,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  treeIntegrityOfSync,
  MockWorkspaceTransactionScope,
  WorkspaceReadTest,
  extensionName,
  handle,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as Option from "effect/Option";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import { HookManager } from "@agentxm/workspace-kernel/materialization";
import { applyPlannedProjections } from "@agentxm/workspace-kernel/projection";
import { SourceHostProviders, SourceNotResolvable } from "@agentxm/workspace-kernel/sources";
import { decodeRelativePathSync } from "@agentxm/extension-model/unstable/path-types";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import { HookManagerLive } from "./manager.js";
import type { LocalHookRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import { WorkspaceCatalogLive } from "@agentxm/workspace-kernel/sources/live";

const writeHookPackage = (
  packageRoot: string,
  name: string,
  options?: {
    readonly runtime?: "bash" | "node" | "python";
    readonly bindings?: ReadonlyArray<Record<string, unknown>>;
  },
) => {
  mkdirSync(nodePath.join(packageRoot, "src"), { recursive: true });
  writeFileSync(
    nodePath.join(packageRoot, "hook.json"),
    JSON.stringify(
      {
        owner: "@acme",
        type: "hook",
        name,
        version: "1.0.0",
        bindings: Object.fromEntries(
          (options?.bindings ?? [{}]).map((_, index) => [
            `binding-${index}`,
            { event: "native", effects: [], coverage: "matched", onFailure: "host" },
          ]),
        ),
        implementations: ["claude-code", "codex", "devin"].map((protocol) => ({
          id: protocol,
          protocol,
          bindings: (options?.bindings ?? [{ event: "PreToolUse", matcher: "Write|Edit" }]).map(
            (binding, index) => ({
              id: `binding-${index}`,
              ...binding,
              handler: {
                type: "command",
                runtime: options?.runtime ?? "bash",
                entrypoint: "src/hook.sh",
              },
            }),
          ),
        })),
      },
      null,
      2,
    ),
  );
  writeFileSync(nodePath.join(packageRoot, "src", "hook.sh"), "#!/usr/bin/env bash\n");
};

const makeLocalHookRef = (name: string, packageRoot: string): LocalHookRef => ({
  type: "hook",
  refType: "local",
  owner: handle("@acme"),
  name: extensionName(name),
  source: { type: "local", path: packageRoot },
  sourcePath: nodePath.basename(packageRoot),
  location: pathToFileURL(packageRoot).href,
  hook: { name: decodeExtensionNameSync(name) },
});

const makeSourceHostProviders = () =>
  Layer.succeed(SourceHostProviders, {
    resolveNamedRegistry: () => Effect.die("not used"),
    find: () => Effect.succeed([]),
    fetch: () =>
      Effect.fail(new SourceNotResolvable({ category: "validation", detail: "not used" })),
    acquireForTransition: () =>
      Effect.fail(new SourceNotResolvable({ category: "validation", detail: "not used" })),
    cloneUrl: () => Option.none(),
    origin: () => "test",
  });

const makeHookManagerLayer = (
  workspaceRoot: string,
  options?: {
    readonly configuredAgents?: NonNullable<Settings["agents"]>;
    /** Hook names exposed as desired local-source hooks with accepted lock rows. */
    readonly hooks?: ReadonlyArray<string>;
  },
) => {
  const hookNames = options?.hooks ?? [];
  const axmDir = nodePath.join(workspaceRoot, ".axm");
  const entries = Object.fromEntries(
    hookNames.map((name) => [name, { source: "./source-hook", enabled: true }]),
  );
  const readLockedHooks = () =>
    Effect.sync(() =>
      Object.fromEntries(
        hookNames.map((name) => [
          name,
          {
            source: { type: "path" as const, path: decodeRelativePathSync("source-hook") },
            identity: { owner: handle("@acme"), name: extensionName(name) },
            resolved: { tree: treeIntegrityOfSync(nodePath.join(workspaceRoot, "source-hook")) },
            treeIntegrity: treeIntegrityOfSync(nodePath.join(workspaceRoot, "source-hook")),
          },
        ]),
      ),
    );
  return HookManagerLive.pipe(
    Layer.provideMerge(WorkspaceCatalogLive),
    Layer.provideMerge(CodingAgentRepositoryLive),
    Layer.provideMerge(NativeWriteAuthorityLive),
    Layer.provideMerge(
      WorkspaceReadTest({
        baseDir: workspaceRoot,
        runtimeDir: axmDir,
        settings: {
          agents: [...(options?.configuredAgents ?? ["claude-code"])],
          hooks: entries,
        },
        acceptedResolutions: readLockedHooks().pipe(
          Effect.map((hooks) => ({ lockfileVersion: 1, skills: {}, hooks })),
        ),
        graph: {
          packMembership: [],
          nodes: hookNames.map((name) => ({
            type: "hook" as const,
            name,
            identity: { authority: "path", locator: "./source-hook" },
            source: "./source-hook",
            enabled: true,
            constraint: UNCONSTRAINED_DESIRED_NODE,
            origins: [{ type: "settings" as const, source: "./source-hook", enabled: true }],
          })),
          mcpSourceClosures: [],
          problems: [],
        },
      }),
    ),
    Layer.provideMerge(MockWorkspaceTransactionScope(axmDir)),
    Layer.provide(makeSourceHostProviders()),
    Layer.provideMerge(WorkspaceFileWriteLocksLive),
    Layer.provideMerge(
      Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NativePlatformTest),
    ),
  );
};

describe("HookManager", () => {
  it.effect("refuses an entrypoint symlink escaping the package before native publication", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-hook-resource-"),
      );
      try {
        const packageRoot = nodePath.join(workspaceRoot, "source-hook");
        writeHookPackage(packageRoot, "audit");
        const entrypoint = nodePath.join(packageRoot, "src/hook.sh");
        rmSync(entrypoint);
        writeFileSync(nodePath.join(workspaceRoot, "outside.sh"), "echo must-not-run\n");
        symlinkSync("../../outside.sh", entrypoint);
        yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          const failure = yield* manager
            .prepareProjection([makeLocalHookRef("audit", packageRoot)])
            .pipe(Effect.flip);
          expect(failure).toMatchObject({
            _tag: "HookDefinitionInvalid",
            cause: { _tag: "PathTraversalDetected" },
          });
          expect(existsSync(nodePath.join(workspaceRoot, ".claude/settings.json"))).toBe(false);
        }).pipe(Effect.provide(makeHookManagerLayer(workspaceRoot, { hooks: ["audit"] })));
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect(
    "refuses an aliased TOML co-reader before settings, canonical content, or native publication",
    () =>
      Effect.gen(function* () {
        const workspaceRoot = mkdtempSync(
          nodePath.join(realpathSync(tmpdir()), "axm-hook-cross-kind-"),
        );
        try {
          const packageRoot = nodePath.join(workspaceRoot, "source-hook");
          writeHookPackage(packageRoot, "audit");
          mkdirSync(nodePath.join(workspaceRoot, ".claude"));
          mkdirSync(nodePath.join(workspaceRoot, ".codex"));
          const native = nodePath.join(workspaceRoot, ".claude/settings.json");
          writeFileSync(native, "");
          symlinkSync(
            "../.claude/settings.json",
            nodePath.join(workspaceRoot, ".codex/config.toml"),
          );
          yield* Effect.gen(function* () {
            const manager = yield* HookManager;
            const prepared = yield* manager
              .prepareProjection([makeLocalHookRef("audit", packageRoot)])
              .pipe(Effect.result);
            expect(prepared._tag).toBe("Failure");
            expect(readFileSync(native, "utf8")).toBe("");
            expect(existsSync(nodePath.join(workspaceRoot, "agent_extensions"))).toBe(false);
          }).pipe(
            Effect.provide(
              makeHookManagerLayer(workspaceRoot, {
                configuredAgents: ["claude-code", "codex"],
                hooks: ["audit"],
              }),
            ),
          );
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
  );

  it.effect("coalesces compatible readers of one aliased native Hook file", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-hook-locations-"),
      );
      try {
        const packageRoot = nodePath.join(workspaceRoot, "source-hook");
        writeHookPackage(packageRoot, "audit", { bindings: [{ event: "SessionStart" }] });
        mkdirSync(nodePath.join(workspaceRoot, ".claude"));
        const native = nodePath.join(workspaceRoot, ".claude/settings.json");
        const alias = nodePath.join(workspaceRoot, ".devin/config.json");
        mkdirSync(nodePath.dirname(alias));
        writeFileSync(native, "{}\n");
        symlinkSync("../.claude/settings.json", alias);
        yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          yield* manager.materializeInstall({ ref: makeLocalHookRef("audit", packageRoot) });
          yield* applyPlannedProjections(manager);
          const beforeRepeat = readFileSync(native, "utf8");
          expect(beforeRepeat.match(/"command":/g)).toHaveLength(1);
          yield* applyPlannedProjections(manager);
          expect(readFileSync(native, "utf8")).toBe(beforeRepeat);
          expect(readlinkSync(alias)).toBe("../.claude/settings.json");
        }).pipe(
          Effect.provide(
            makeHookManagerLayer(workspaceRoot, {
              configuredAgents: ["claude-code", "devin"],
              hooks: ["audit"],
            }),
          ),
        );
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("renders Claude Code registrations beside foreign ones", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(nodePath.join(realpathSync(tmpdir()), "axm-hook-manager-"));
      try {
        const settingsDir = nodePath.join(workspaceRoot, ".claude");
        mkdirSync(settingsDir, { recursive: true });
        const settingsPath = nodePath.join(settingsDir, "settings.json");
        writeFileSync(
          settingsPath,
          '{\n  "hooks": {\n    "Stop": [{ "hooks": [{ "type": "command", "command": "echo keep" }] }]\n  }\n}\n',
        );

        const packageRoot = nodePath.join(workspaceRoot, "source-hook");
        writeHookPackage(packageRoot, "identity-check");

        yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          yield* manager.materializeInstall({
            ref: makeLocalHookRef("identity-check", packageRoot),
          });
          yield* applyPlannedProjections(manager);
        }).pipe(Effect.provide(makeHookManagerLayer(workspaceRoot, { hooks: ["identity-check"] })));

        const raw = readFileSync(settingsPath, "utf8");
        expect(raw).toContain("echo keep");
        expect(raw).toContain('"PreToolUse"');
        expect(raw).toContain('"matcher": "Write|Edit"');
        expect(raw).toContain("agent_extensions/_local/project/source-hook/src/hook.sh");
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("uses python3 for Python native commands", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(nodePath.join(realpathSync(tmpdir()), "axm-python-hook-"));
      try {
        const packageRoot = nodePath.join(workspaceRoot, "source-hook");
        writeHookPackage(packageRoot, "audit", { runtime: "python" });
        yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          yield* manager.materializeInstall({ ref: makeLocalHookRef("audit", packageRoot) });
          yield* applyPlannedProjections(manager);
        }).pipe(Effect.provide(makeHookManagerLayer(workspaceRoot, { hooks: ["audit"] })));
        expect(
          readFileSync(nodePath.join(workspaceRoot, ".claude/settings.json"), "utf8"),
        ).toContain("python3 ");
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("uses Devin's catalog hook writer dialect", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-hook-manager-devin-"),
      );
      try {
        const packageRoot = nodePath.join(workspaceRoot, "source-hook");
        writeHookPackage(packageRoot, "devin-check");

        yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          yield* manager.materializeInstall({
            ref: makeLocalHookRef("devin-check", packageRoot),
          });
          yield* applyPlannedProjections(manager);
        }).pipe(
          Effect.provide(
            makeHookManagerLayer(workspaceRoot, {
              configuredAgents: ["devin"],
              hooks: ["devin-check"],
            }),
          ),
        );

        const raw = readFileSync(nodePath.join(workspaceRoot, ".devin", "config.json"), "utf8");
        expect(raw).toContain('"PreToolUse"');
        expect(raw).toContain('"matcher": "Write|Edit"');
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("refuses a retained contributor whose tree differs from its accepted row", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-hook-retained-hash-"),
      );
      try {
        const packageRoot = nodePath.join(workspaceRoot, "source-hook");
        writeHookPackage(packageRoot, "audit");
        const canonicalRoot = nodePath.join(
          workspaceRoot,
          "agent_extensions/_local/project/source-hook",
        );
        const failure = yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          yield* manager.materializeInstall({ ref: makeLocalHookRef("audit", packageRoot) });
          writeFileSync(nodePath.join(canonicalRoot, "src/hook.sh"), "#!/bin/sh\n");
          return yield* manager.projectionPlans().pipe(Effect.flip);
        }).pipe(Effect.provide(makeHookManagerLayer(workspaceRoot, { hooks: ["audit"] })));
        expect(failure).toMatchObject({ _tag: "ContributorTreeMismatch" });
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("refuses an unwritable writer route before writing outside the workspace", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-hook-one-call-"),
      );
      const outside = mkdtempSync(nodePath.join(realpathSync(tmpdir()), "axm-hook-outside-"));
      try {
        const packageRoot = nodePath.join(workspaceRoot, "source-audit");
        writeHookPackage(packageRoot, "audit");
        symlinkSync(outside, nodePath.join(workspaceRoot, ".claude"));
        const failure = yield* Effect.gen(function* () {
          const manager = yield* HookManager;
          return yield* manager
            .prepareProjection([makeLocalHookRef("audit", packageRoot)])
            .pipe(Effect.flip);
        }).pipe(Effect.provide(makeHookManagerLayer(workspaceRoot)));
        expect(failure).toMatchObject({ _tag: "HookDefinitionInvalid" });
        expect(existsSync(nodePath.join(outside, "settings.json"))).toBe(false);
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
        rmSync(outside, { recursive: true, force: true });
      }
    }),
  );
});
