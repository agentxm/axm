import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as ConfigProvider from "effect/ConfigProvider";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { OfflineHttpClient, RegistryClientFactoryTest } from "@agentxm/registry-client/testing";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceStateLive } from "../../workspace-state/live.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import {
  withWorkspaceObservationReadView,
  withLiveWorkspaceObservations,
} from "../../workspace-state/index.js";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import type { McpServerEntry } from "../../workspace-state/index.js";
import * as Layer from "effect/Layer";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import {
  collectNativeAgentMcpServers,
  inspectDesiredMcpServer,
  withMcpInspectionReadView,
} from "./inspection.js";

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
      yield* withWorkspaceObservationReadView(
        withMcpInspectionReadView(
          Effect.gen(function* () {
            const before = yield* inspectAgentMcpServer(request);
            expect(before.status).toBe("absent");
            writeCodexConfig(workspaceRoot, ["[mcp_servers.context]", 'command = "different"']);
            expect(yield* inspectAgentMcpServer(request)).toEqual(before);
            yield* withLiveWorkspaceObservations(Effect.void);
            // The MCP wrapper is still open, but its workspace observations expired.
            expect((yield* inspectAgentMcpServer(request)).status).toBe("drift");
          }),
        ),
      ).pipe(Effect.provide(state));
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
