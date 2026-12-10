import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { vi } from "vitest";
import { parse as parseJsonc } from "jsonc-parser";
vi.mock("jsonc-parser", { spy: true });
import { parseNativeConfigRoot } from "../../agent-adapters/index.js";
import { WorkspaceFileWriteLocks } from "../../settlement/index.js";
import { parse as parseToml } from "smol-toml";
vi.mock("smol-toml", { spy: true });
import * as Effect from "effect/Effect";
import * as ConfigProvider from "effect/ConfigProvider";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { OfflineHttpClient, RegistryClientFactoryTest } from "@agentxm/registry-client/testing";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceStateLive } from "../../workspace-state/live.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { workspaceQuery, withLiveWorkspaceObservations } from "../../workspace-state/index.js";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import type { McpServerEntry } from "../../workspace-state/index.js";
import * as Layer from "effect/Layer";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import { collectNativeAgentMcpServers, inspectDesiredMcpServer } from "./inspection.js";

/** One agent's inspection of one connection, judged from the desired-state facts. */
const inspectAgentMcpServer = (args: {
  readonly workspaceRoot: string;
  readonly scope: "project" | "user";
  readonly agentId: string;
  readonly serverName: string;
  readonly entry: McpServerEntry;
}) =>
  inspectDesiredMcpServer({
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    workspaceRoot: args.workspaceRoot,
    scope: args.scope,
    agentIds: [args.agentId],
    node: {
      name: args.serverName,
      authority: args.entry.kind === "inline" ? "inline" : "sourced",
    },
    entry: args.entry,
    canonicalPaths: [],
  }).pipe(
    Effect.flatMap(({ inspections }) =>
      inspections[0] === undefined
        ? Effect.die(`no inspection for ${args.agentId}`)
        : Effect.succeed(inspections[0]),
    ),
  );

const withNode = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(Layer.merge(NodeServices.layer, NativeWriteAuthorityPermissive)));

describe("partial native MCP inventory", () => {
  it.effect(
    "uses searched directory membership for missing readers and reopens the next inventory",
    () =>
      withNode(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const root = yield* fs.makeTempDirectoryScoped();
          const directory = path.join(root, ".trae");
          const file = path.join(directory, "mcp.json");
          const lstat = vi.fn(fs.lstat);
          const read = collectNativeAgentMcpServers({
            workspaceRoot: root,
            scope: "project",
            agentIds: ["trae", "codex"],
            nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
            declaredMcpNames: new Set(),
          }).pipe(Effect.provideService(FileSystem.FileSystem, { ...fs, lstat }));

          expect(yield* read).toEqual({ servers: [], diagnostics: [] });
          expect(lstat).not.toHaveBeenCalledWith(file);
          yield* fs.makeDirectory(directory);
          yield* fs.writeFileString(
            file,
            JSON.stringify({ mcpServers: { discovered: { command: "tool" } } }),
          );
          expect((yield* read).servers).toMatchObject([
            { agentId: "trae", serverName: "discovered" },
          ]);

          yield* fs.remove(file);
          yield* fs.writeFileString(path.join(directory, "axm.json"), "{}");
          const foreign = yield* read;
          expect(foreign.servers).toEqual([]);
          expect(foreign.diagnostics).toMatchObject([
            { stage: "resolve", claimantAgentIds: ["trae"] },
          ]);
        }).pipe(Effect.scoped),
      ),
  );

  it.effect("retains a healthy container beside a malformed aliased container", () =>
    withNode(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-mcp-partial-containers-" });
        const physical = path.join(root, ".mcp.json");
        const alias = path.join(root, "crush.json");
        yield* fs.writeFileString(
          physical,
          JSON.stringify({ mcpServers: { healthy: { command: "node" } }, mcp: [] }),
        );
        yield* fs.symlink(".mcp.json", alias);
        const inventory = yield* collectNativeAgentMcpServers({
          workspaceRoot: root,
          scope: "project",
          agentIds: ["claude-code", "crush"],
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
          declaredMcpNames: new Set(["healthy"]),
        });
        expect(inventory.servers.map((server) => server.serverName)).toEqual(["healthy"]);
        expect(inventory.diagnostics).toMatchObject([
          {
            address: { path: physical, keys: ["mcp"] },
            aliases: [alias],
            claimantAgentIds: ["crush"],
            stage: "decode",
          },
        ]);
      }).pipe(Effect.scoped),
    ),
  );
});

const contextEntry = {
  kind: "inline",
  connection: {
    transport: "stdio",
    command: "npx",
    args: ["-y", "@acme/context-mcp"],
    env: { ACME_REGION: "west" },
  },
  enabled: true,
} satisfies McpServerEntry;

const registryContextEntry = {
  kind: "sourced",
  source: "@acme/mcps/context",
  enabled: true,
} satisfies McpServerEntry;

const writeCodexConfig = (workspaceRoot: string, lines: ReadonlyArray<string>) => {
  const configDir = nodePath.join(workspaceRoot, ".codex");
  mkdirSync(configDir, { recursive: true });
  writeFileSync(nodePath.join(configDir, "config.toml"), `${lines.join("\n")}\n`);
};

describe("agent MCP config inspection", () => {
  it.effect("preserves unreadable-manifest evidence without reporting currency", () =>
    withNode(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-mcp-source-probe-" });
        const blocked = path.join(root, "unavailable/mcp.json");
        const cause = PlatformError.systemError({
          _tag: "PermissionDenied",
          module: "FileSystem",
          method: "exists",
          pathOrDescriptor: blocked,
          cause: new Error("private-provider-detail"),
        });
        const result = yield* inspectDesiredMcpServer({
          workspaceRoot: root,
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
          scope: "project",
          agentIds: ["claude-code"],
          node: { name: "context", authority: "sourced" },
          entry: {
            ...registryContextEntry,
            distribution: {
              kind: "package",
              registryType: "npm",
              identifier: "@acme/context",
              transport: "stdio",
            },
          },
          canonicalPaths: ["unavailable"],
          state: "projected",
        }).pipe(
          Effect.provideService(FileSystem.FileSystem, {
            ...fs,
            exists: (target) => (target === blocked ? Effect.fail(cause) : fs.exists(target)),
            // A path whose probe fails cannot be read either.
            readFileString: (target, encoding) =>
              target === blocked
                ? Effect.fail(
                    PlatformError.systemError({
                      _tag: "PermissionDenied",
                      module: "FileSystem",
                      method: "readFileString",
                      pathOrDescriptor: blocked,
                    }),
                  )
                : fs.readFileString(target, encoding),
          }),
        );
        expect(result.sourceDiagnostics).toHaveLength(1);
        expect(result.sourceDiagnostics?.[0]).toMatchObject({ _tag: "McpConfigIoFailed", cause });
        expect(result.current).toBe(false);
        expect(result.inspections[0]?.status).toBe("unverified");
        expect(JSON.stringify(result.outcomes)).not.toContain("private-provider-detail");
      }).pipe(Effect.scoped),
    ),
  );

  it.effect(
    "a locked native reader reacquires the file and shares only syntax for its exact current grammar and text",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const workspaceRoot = yield* host.makeTempDirectoryScoped();
        const file = nodePath.join(workspaceRoot, "settings.json");
        const first = '{ "setting": "original" /* selected live */ }';
        const second = '{ "setting": "replaced" /* selected live */ }';
        yield* host.writeFileString(file, first);
        let payloads = 0;
        const count = (path: string) => {
          if (path === file) payloads++;
        };
        const fs = FileSystem.make({
          ...host,
          readFile: (path) =>
            Effect.suspend(() => {
              count(path);
              return host.readFile(path);
            }),
        });
        const state = (
          root = workspaceRoot,
          observationView?: Parameters<typeof WorkspaceStateLive>[0]["observationView"],
        ) =>
          WorkspaceStateLive({
            projectRoot: decodeAbsolutePathSync(root),
            ...(observationView ? { observationView } : {}),
            scope: "project",
            allowUninitialized: true,
          }).pipe(
            Layer.provide(WorkspaceFileWriteLocksLive),
            Layer.provide(RegistryClientFactoryTest(OfflineHttpClient)),
            Layer.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({
                  env: { AXM_USER_HOME: nodePath.join(workspaceRoot, "home") },
                }),
              ),
            ),
            Layer.provide(Layer.succeed(FileSystem.FileSystem, fs)),
          );
        const read = (format: "json" | "jsonc", input = file, address = input) =>
          Effect.gen(function* () {
            const source = yield* FileSystem.FileSystem;
            return yield* parseNativeConfigRoot({
              format,
              source: address,
              raw: yield* source.readFileString(input),
              onFailure: (failure) => failure,
            });
          });
        const calls = (raw: string) =>
          vi.mocked(parseJsonc).mock.calls.filter(([input]) => input === raw).length;
        yield* Effect.gen(function* () {
          const lock = yield* WorkspaceFileWriteLocks;
          const selected = yield* workspaceQuery(read("jsonc"));
          Reflect.set(selected, "setting", "caller mutation");
          const sibling = nodePath.join(workspaceRoot, "other.json");
          const siblingText = '{"other":"native"}';
          yield* host.writeFileString(sibling, siblingText);
          expect(yield* workspaceQuery(read("jsonc", sibling))).toEqual({ other: "native" });
          expect(calls(siblingText)).toBe(1);
          const locked = withLiveWorkspaceObservations(lock.withLock(file, read("jsonc")));
          expect(yield* locked).toEqual({ setting: "original" });
          expect(payloads).toBe(2);
          expect(calls(first)).toBe(1);
          expect(
            yield* withLiveWorkspaceObservations(lock.withLock(file, Effect.flip(read("json")))),
          ).toMatchObject({ reason: "syntax" });
          expect(calls(first)).toBe(2);
          yield* host.writeFileString(file, second);
          expect(yield* locked).toEqual({ setting: "replaced" });
          expect(payloads).toBe(4);
          expect(calls(second)).toBe(1);
          const otherPort: FileSystem.FileSystem = {
            ...fs,
            readFileString: () => Effect.succeed(second),
          };
          expect(
            yield* withLiveWorkspaceObservations(
              Effect.provideService(read("jsonc"), FileSystem.FileSystem, otherPort),
            ),
          ).toEqual({ setting: "replaced" });
          expect(calls(second)).toBe(2);
          expect(yield* locked).toEqual({ setting: "replaced" });
          expect(payloads).toBe(5);
          expect(calls(second)).toBe(2);
          const indexRoot = yield* host.makeTempDirectoryScoped();
          const staged = nodePath.join(indexRoot, "settings.json");
          yield* host.writeFileString(staged, second);
          const fromIndex = workspaceQuery(read("jsonc", staged, file));
          yield* Effect.gen(function* () {
            expect(yield* fromIndex).toEqual({ setting: "replaced" });
            expect(yield* fromIndex).toEqual({ setting: "replaced" });
          }).pipe(
            Effect.provide(
              state(indexRoot, {
                kind: "git-index",
                readRoot: indexRoot,
                displayRoot: workspaceRoot,
                fingerprint: "selected-native-config",
              }),
            ),
          );
          expect(calls(second)).toBe(4);
          expect(yield* locked).toEqual({ setting: "replaced" });
          expect(calls(second)).toBe(4);
        }).pipe(Effect.provide(state()), Effect.provideService(FileSystem.FileSystem, fs));
      }).pipe(
        Effect.scoped,
        Effect.provide(WorkspaceFileWriteLocksLive.pipe(Layer.provideMerge(NativePlatformTest))),
      ),
  );

  it.effect("retires MCP observations with the enclosing workspace phase", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const workspaceRoot = yield* fs.makeTempDirectoryScoped();
      const request = {
        workspaceRoot,
        scope: "project" as const,
        agentId: "codex",
        serverName: "context",
        entry: contextEntry,
      };
      const state = WorkspaceStateLive({
        projectRoot: decodeAbsolutePathSync(workspaceRoot),
        scope: "project",
        allowUninitialized: true,
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(RegistryClientFactoryTest(OfflineHttpClient)),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${workspaceRoot}/home` } }),
          ),
        ),
      );
      const file = nodePath.join(workspaceRoot, ".codex", "config.toml");
      let reads = 0;
      const counted = FileSystem.make({
        ...fs,
        readFile: (target) =>
          Effect.suspend(() => {
            if (target === file) reads++;
            return fs.readFile(target);
          }),
      });
      writeCodexConfig(workspaceRoot, ["[mcp_servers.other]", 'command = "present"']);
      const parses = (needle: string) =>
        vi.mocked(parseToml).mock.calls.filter(([raw]) => raw.includes(needle)).length;
      yield* workspaceQuery(
        Effect.gen(function* () {
          const [one, two] = yield* Effect.all(
            [inspectAgentMcpServer(request), inspectAgentMcpServer(request)],
            { concurrency: 2 },
          );
          expect(one.status).toBe("absent");
          expect(two).toEqual(one);
          expect(reads).toBe(1);
          expect(parses('command = "present"')).toBe(1);
          writeCodexConfig(workspaceRoot, [
            "[mcp_servers.context]",
            'command = "intervening-edit"',
          ]);
          expect(yield* inspectAgentMcpServer(request)).toEqual(one);
          expect(reads).toBe(1);
          yield* withLiveWorkspaceObservations(Effect.void);
          expect((yield* inspectAgentMcpServer(request)).status).toBe("drift");
          expect(reads).toBe(2);
          expect(parses('command = "intervening-edit"')).toBe(1);
        }),
      ).pipe(Effect.provideService(FileSystem.FileSystem, counted), Effect.provide(state));
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativePlatformTest, NativeWriteAuthorityPermissive)),
    ),
  );

  it.effect("does not infer sourced currency from native presence without a manifest", () =>
    withNode(
      Effect.gen(function* () {
        const workspaceRoot = realpathSync(
          mkdtempSync(nodePath.join(tmpdir(), "axm-inspect-codex-registry-")),
        );
        try {
          writeCodexConfig(workspaceRoot, [
            "[mcp_servers.context]",
            'url = "https://mcp.acme.test/mcp"',
            "enabled = true",
            "",
            '[mcp_servers.context."x-axm"]',
            "v = 1",
            "managed = true",
            'ext = "@acme/mcps/context"',
            'source = "registry"',
            'ref = "@acme/mcps/context"',
          ]);

          const result = yield* inspectAgentMcpServer({
            workspaceRoot,
            scope: "project",
            agentId: "codex",
            serverName: "context",
            entry: registryContextEntry,
          });

          expect(result.status).toBe("unverified");
          expect(result.path).toBe(nodePath.join(workspaceRoot, ".codex/config.toml"));
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );
});
