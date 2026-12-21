import { LocalInspection } from "../index.js";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import { McpSourceKey, WorkspaceRecords } from "@agentxm/workspace-kernel/workspace-state";
import { makeRegistryMcpServerLockEntry } from "@agentxm/workspace-kernel/workspace-state/testing";

import { listByType } from "../type-list/type-lists.js";
import { inspectionRegistryUrl, makeInspectionFixture } from "../testing.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

/** Both connections share one accepted resolution, keyed by the shared identity. */
const acceptedResolution = makeRegistryMcpServerLockEntry({
  owner: decodeHandleSync("@acme"),
  name: "context",
  endpoint: decodeRegistryEndpointSync(inspectionRegistryUrl),
});

describe("List locally named MCP connections as a machine document", () => {
  it.effect("keeps unknown native presence distinct from missing configuration", () => {
    const fixture = makeInspectionFixture({
      settings: {
        agents: ["codex"],
        mcpServers: {
          local: { connection: { transport: "stdio", command: "example" } },
          sourced: { source: "@acme/mcps/example" },
        },
      },
      files: { ".codex/config.toml": "invalid [toml" },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const document = yield* listByType({ type: "mcp-server" });
          expect(document.items).toMatchObject([
            { name: "local", configurationPresent: null },
            { name: "sourced", installed: false },
          ]);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  it.effect("shares a canonical package only among connections bound to its Registry", () => {
    const other = decodeRegistryEndpointSync("https://other.example.test");
    const separateResolution = makeRegistryMcpServerLockEntry({
      owner: decodeHandleSync("@acme"),
      name: "context",
      endpoint: other,
      resolvedVersion: decodeVersionSync("2.0.0"),
    });
    const packageRoot = `agent_extensions/${new URL(inspectionRegistryUrl).hostname}/@acme/mcps/context`;
    // A native entry for the missing other-context package cannot establish
    // that its source exists, even when the same name is installed elsewhere.
    const fixture = makeInspectionFixture({
      settings: {
        agents: ["codex"],
        defaultRegistry: "other",
        sources: [
          { name: "test", type: "registry", location: inspectionRegistryUrl },
          { name: "other", type: "registry", location: other.href },
        ],
        mcpServers: {
          "work-context": { source: "test:@acme/mcps/context", enabled: true },
          "personal-context": { source: "test:@acme/mcps/context", enabled: true },
          "other-context": { source: "@acme/mcps/context", enabled: true },
        },
      },
      lockfile: {
        mcpServers: {
          [McpSourceKey.fromLockEntry(acceptedResolution)]: acceptedResolution,
          [McpSourceKey.fromLockEntry(separateResolution)]: separateResolution,
        },
      },
      files: {
        ".codex/config.toml": '[mcp_servers.other-context]\ncommand = "example"\n',
        [packageRoot + "/mcp.json"]: JSON.stringify({
          owner: "@acme",
          type: "mcp-server",
          name: "context",
          version: "1.0.0",
          server: { name: "io.acme/context", description: "Context server", version: "1.0.0" },
        }),
      },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const document = yield* listByType({ type: "mcp-server" });
          expect(document.count).toBe(3);
          const rows = yield* (yield* WorkspaceRecords).rows("mcp-server");
          expect(rows).toMatchObject([
            { name: "other-context", installed: false, observedAgents: ["codex"] },
            { name: "personal-context", installed: true, paths: [packageRoot] },
            { name: "work-context", installed: true, paths: [packageRoot] },
          ]);
          const connections = document.items.filter((item) => item.type === "mcp-server");
          expect(connections.map((item) => item.localName).sort()).toEqual([
            "other-context",
            "personal-context",
            "work-context",
          ]);
          for (const item of connections) {
            const shared = item.localName !== "other-context";
            expect(item).toMatchObject({ installed: shared });
            expect(item.source).toMatchObject({
              kind: "registry",
              locator: shared ? "test:@acme/mcps/context" : "@acme/mcps/context",
              identity: expect.stringContaining("@acme/mcps/context"),
            });
            expect(item).toMatchObject({
              resolution: {
                kind: "registry",
                version: shared ? "1.0.0" : "2.0.0",
                integrity: `sha512-${"A".repeat(86)}==`,
              },
            });
          }
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});

/**
 * One projected MCP entry exactly as reconciliation leaves it in an agent's
 * own configuration file, with no AXM ownership property.
 */
const projectedNativeConfig = `${JSON.stringify(
  {
    mcpServers: {
      demo: {
        type: "stdio",
        command: "node",
        args: ["server.js"],
      },
    },
  },
  null,
  2,
)}\n`;

/**
 * Every configured agent is accounted for: the two that carry the connection
 * report `current`, the one without project-scope MCP support reports
 * `unsupported`, and known support without a verified writer remains blocked.
 */
const agentOutputStatusRows = [
  { agentId: "claude-code", outcome: "current" },
  { agentId: "cursor", outcome: "current" },
  { agentId: "hermes", outcome: "unsupported" },
  { agentId: "amp", outcome: "blocked", reasonCode: "mcp-unverified" },
] as const;

describe("Report every configured agent's outcome for a connection", () => {
  for (const readers of [["claude-code"], ["claude-code", "github-copilot-cli"]]) {
    it.effect(
      `distinguishes a shared file's configured readers (${readers.join(", ")}) from direct observations`,
      () => {
        const fixture = makeInspectionFixture({
          settings: {
            agents: [...readers, "codex"],
            mcpServers: {
              demo: { connection: { transport: "stdio", command: "node", args: ["server.js"] } },
            },
          },
          files: {
            ".mcp.json": projectedNativeConfig,
            ".codex/config.toml": '[mcp_servers.demo]\ncommand = "node"\nargs = ["server.js"]\n',
          },
        });
        return fixture
          .provide(
            Effect.gen(function* () {
              const document = yield* listByType({ type: "mcp-server" });
              const [item] = document.items;
              expect(item).toMatchObject({
                localName: "demo",
                source: { kind: "inline" },
                management: "direct",
                configurationPresent: true,
              });
              for (const field of ["installed", "version", "resolution"])
                expect(item).not.toHaveProperty(field);
              expect(item?.agents.observed).toEqual(["codex"]);
              expect(document.nativeLocations).toMatchObject([
                {
                  address: {
                    path: expect.stringMatching(/\.mcp\.json$/u),
                    keys: ["mcpServers", "demo"],
                  },
                  configuredConsumers: readers,
                  state: "unverified",
                },
              ]);
              expect(item?.inspection).toEqual({
                state: "not-requested",
                nativeLocationRefs: [document.nativeLocations?.[0]?.id],
              });
            }),
          )
          .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
      },
    );
  }

  it.effect("reports each configured agent's outcome instead of omitting it", () => {
    const fixture = makeInspectionFixture({
      settings: {
        agents: agentOutputStatusRows.map((entry) => entry.agentId),
        mcpServers: {
          demo: { connection: { transport: "stdio", command: "node", args: ["server.js"] } },
        },
      },
      files: {
        ".mcp.json": projectedNativeConfig,
        ".cursor/mcp.json": projectedNativeConfig,
      },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const document = yield* LocalInspection.query({
            selection: { kind: "all" },
            types: ["mcp-server"],
          });
          const item = document.items.find((candidate) => candidate.identity.name === "demo");
          expect(item).toMatchObject({
            accepted: { state: "not-applicable" },
            observed: { state: "not-applicable" },
            editing: { kind: "inline-configuration" },
          });
          expect(item?.mcp).not.toHaveProperty("sourceVersionLocked");
          const outcomes = item?.agentOutputStatuses ?? [];

          expect(outcomes.map((outcome) => outcome.agentId).sort()).toEqual(
            agentOutputStatusRows.map((entry) => entry.agentId).sort(),
          );
          for (const row of agentOutputStatusRows) {
            const outcome = outcomes.find((candidate) => candidate.agentId === row.agentId);
            expect(outcome?.outcome, row.agentId).toBe(row.outcome);
            if ("reasonCode" in row) expect(outcome?.reasonCode, row.agentId).toBe(row.reasonCode);
          }
          expect(outcomes.map((outcome) => outcome.outcome)).not.toContain("not-applicable");
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
