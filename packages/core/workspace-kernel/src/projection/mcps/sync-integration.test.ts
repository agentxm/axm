import { CanonicalNativePathLive } from "../../locations/live.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as FileSystem from "effect/FileSystem";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { CONFIGURABLE_AGENT_IDS } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import * as Layer from "effect/Layer";
import type { McpServerEntry } from "../../workspace-state/index.js";
import {
  configuredMcpCapability,
  declaredMcpWriterTargets,
  removeMcpServerFromAgents,
  syncInlineMcpServerToAgents,
  type SyncInlineMcpServerArgs,
} from "../../agent-adapters/index.js";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import { inspectDesiredMcpServer } from "./inspection.js";

/** One agent's outcome from the shared writer. */
const syncInlineMcpServerToAgent = (
  agentId: string,
  args: Omit<SyncInlineMcpServerArgs, "nativeDirectoryInputs">,
) =>
  syncInlineMcpServerToAgents([agentId], {
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    ...args,
  }).pipe(
    Effect.flatMap((outcomes) =>
      outcomes[0] === undefined
        ? Effect.die(`no outcome for ${agentId}`)
        : Effect.succeed(outcomes[0]),
    ),
  );

/** The per-agent inspections of one inline connection. */
const inspectInlineAcrossAgents = (args: {
  readonly workspaceRoot: string;
  readonly scope: "project" | "user";
  readonly agentIds: ReadonlyArray<string>;
  readonly serverName: string;
  readonly entry: McpServerEntry;
}) =>
  inspectDesiredMcpServer({
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    workspaceRoot: args.workspaceRoot,
    scope: args.scope,
    agentIds: args.agentIds,
    node: { name: args.serverName, authority: "inline" },
    entry: args.entry,
    canonicalPaths: [],
  }).pipe(Effect.map(({ inspections }) => inspections));

const configurableMcpCases = CONFIGURABLE_AGENT_IDS.flatMap((agentId) => {
  const capability = configuredMcpCapability(agentId);
  if (capability === undefined) return [];
  const targets = declaredMcpWriterTargets(capability).map(({ target }) => target);
  const target =
    targets.find((candidate) => candidate.scope === "project") ??
    targets.find((candidate) => candidate.scope === "user");
  if (target === undefined) return [];
  return [{ agentId, scope: target.scope, transports: capability.native.transports }];
});

const inlineEntry = {
  kind: "inline",
  connection: {
    transport: "stdio",
    command: "npx",
    args: ["-y", "example-mcp-server"],
    env: { EXAMPLE_REGION: "us-east-1" },
  },
  enabled: true,
} satisfies McpServerEntry;
const inlineRemoteEntry = {
  kind: "inline",
  connection: { transport: "streamable-http", url: "https://mcp.example.com/api", headers: {} },
  enabled: true,
} satisfies McpServerEntry;

const entryForTransports = (transports: ReadonlyArray<string>): McpServerEntry =>
  transports.includes("stdio") ? inlineEntry : inlineRemoteEntry;

const withNode = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.provide(
      Layer.mergeAll(
        NodeServices.layer,
        NativeWriteAuthorityPermissive,
        Layer.provide(CanonicalNativePathLive, NodeServices.layer),
      ),
    ),
  );

const withHome = <A, E, R>(home: string, effect: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const previous = process.env["HOME"];
      process.env["HOME"] = home;
      return previous;
    }),
    () => effect,
    (previous) =>
      Effect.sync(() => {
        if (previous === undefined) {
          delete process.env["HOME"];
        } else {
          process.env["HOME"] = previous;
        }
      }),
  );

describe("mcp-sync helpers", () => {
  for (const testCase of configurableMcpCases)
    it.effect(
      `writes a config inspection reads as a match for ${testCase.agentId} in ${testCase.scope} scope`,
      () =>
        withNode(
          Effect.gen(function* () {
            const workspaceRoot = mkdtempSync(
              nodePath.join(tmpdir(), `axm-mcp-${testCase.agentId}-`),
            );
            try {
              const entry = entryForTransports(testCase.transports);
              yield* withHome(
                workspaceRoot,
                Effect.gen(function* () {
                  const outcome = yield* syncInlineMcpServerToAgent(testCase.agentId, {
                    workspaceRoot,
                    serverName: "example-server",
                    scope: testCase.scope,
                    entry,
                  });
                  expect(outcome._tag, testCase.agentId).toBe("success");
                  const inspection = yield* inspectInlineAcrossAgents({
                    workspaceRoot,
                    scope: testCase.scope,
                    agentIds: [testCase.agentId],
                    serverName: "example-server",
                    entry,
                  });
                  expect(inspection[0]?.status, testCase.agentId).toBe("match");
                  const disabledArgs = {
                    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
                    workspaceRoot,
                    scope: testCase.scope,
                    agentIds: [testCase.agentId],
                    node: { name: "example-server", authority: "inline" as const, enabled: false },
                    entry: { ...entry, enabled: false },
                    canonicalPaths: [],
                  };
                  expect((yield* inspectDesiredMcpServer(disabledArgs)).current).toBe(false);
                  yield* removeMcpServerFromAgents([testCase.agentId], {
                    nativeDirectoryInputs: disabledArgs.nativeDirectoryInputs,
                    workspaceRoot,
                    scope: testCase.scope,
                    serverName: "example-server",
                    disableOnly: true,
                  });
                  expect((yield* inspectDesiredMcpServer(disabledArgs)).current).toBe(true);
                }),
              );
            } finally {
              rmSync(workspaceRoot, { recursive: true, force: true });
            }
          }),
        ),
    );

  it.effect("writes one project MCP file every sharing agent reads", () =>
    withNode(
      Effect.gen(function* () {
        const agentIds = [
          "claude-code",
          "codebuddy",
          "command-code",
          "github-copilot-cli",
          "qoder",
        ];
        const entry = {
          kind: "inline",
          connection: {
            transport: "stdio",
            command: "npx",
            args: ["-y", "linear-mcp-server"],
            env: { REGION: "us-east-1" },
          },
          enabled: true,
        } as const;

        const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-shared-sync-"));
        try {
          const outcomes = yield* syncInlineMcpServerToAgents(agentIds, {
            nativeDirectoryInputs: { skillsDirectoryOverrides: {} },

            workspaceRoot,
            serverName: "linear",
            scope: "project",
            entry,
          });
          expect(outcomes.every((outcome) => outcome._tag === "success")).toBe(true);

          const inspections = yield* inspectInlineAcrossAgents({
            workspaceRoot,
            scope: "project",
            agentIds,
            serverName: "linear",
            entry,
          });
          expect(inspections.every((inspection) => inspection.status === "match")).toBe(true);

          const fs = yield* FileSystem.FileSystem;
          const config = yield* fs.readFileString(`${workspaceRoot}/.mcp.json`);
          expect(config).not.toContain('"enabled"');
          expect(config).toMatch(/"type":\s*"stdio"/);
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );
});
