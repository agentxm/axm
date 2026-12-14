import { LocalInspection } from "../index.js";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";

import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions";
import { makeRegistryMcpServerLockEntry } from "@agentxm/workspace-kernel/workspace-state/testing";

import { listMcpServers } from "../type-list/type-lists.js";
import { inspectionRegistryUrl, makeInspectionFixture } from "../testing.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

export const specification = defineSpecification({
  requirement: "cli/mcps/list/local-name-source-and-resolution-are-distinct",
  title: "The machine MCP inventory distinguishes local connection identity from source resolution",
  statement:
    "When MCP servers are listed in machine output, AXM shall report each connection's local name, its source, and its accepted resolution as distinct fields, so that connections sharing one source remain individually identifiable, and show --all shall report every configured agent's outcome for the connection — naming an agent that cannot represent it as unsupported rather than omitting it.",
  class: "functional",
  role: "interface",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics", "agent-interoperability"],
  boundaryRationale:
    "Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.",
  boundary: "platform",
  methods: ["example", "contract"],
  derivedFrom: [
    "packages/core/workspace-features/src/inspection/type-list/mcp-servers.ts",
    // The reconciliation half of the every-agent rule — what actually reaches
    // each agent's native configuration — is cli/mcps/projects-to-every-configured-agent.
    "cli/mcps/projects-to-every-configured-agent",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

/** Both connections share one accepted resolution, keyed by the shared identity. */
const sharedIdentity = `registry:${encodeURIComponent(inspectionRegistryUrl)}:@acme/mcps/context`;
const acceptedResolution = makeRegistryMcpServerLockEntry({
  owner: decodeHandleSync("@acme"),
  name: "context",
  endpoint: decodeRegistryEndpointSync(inspectionRegistryUrl),
});

describe("List locally named MCP connections as a machine document", () => {
  it.effect("emits discriminated local, source, and resolution fields", () => {
    // Two local connections accept the same published MCP server.
    const fixture = makeInspectionFixture({
      settings: {
        defaultRegistry: "test",
        sources: [{ name: "test", type: "registry", location: inspectionRegistryUrl }],
        mcpServers: {
          "work-context": { source: "test:@acme/mcps/context", enabled: true },
          "personal-context": { source: "test:@acme/mcps/context", enabled: true },
        },
      },
      lockfile: { mcpServers: { [sharedIdentity]: acceptedResolution } },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const { document } = yield* listMcpServers({});
          expect(document.count).toBe(2);
          expect(document.items.map((item) => item.localName).sort()).toEqual([
            "personal-context",
            "work-context",
          ]);
          for (const item of document.items) {
            expect(item.source).toMatchObject({
              kind: "registry",
              locator: "test:@acme/mcps/context",
              identity: expect.stringContaining("@acme/mcps/context"),
            });
            expect(item.resolution).toMatchObject({
              kind: "registry",
              version: "1.0.0",
              integrity: `sha512-${"A".repeat(86)}==`,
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
const agentOutcomeRows = [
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
              const { document } = yield* listMcpServers({});
              const [item] = document.items;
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
        agents: agentOutcomeRows.map((entry) => entry.agentId),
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
          expect(item).toBeDefined();
          const outcomes = item?.agentOutcomes ?? [];

          expect(outcomes.map((outcome) => outcome.agentId).sort()).toEqual(
            agentOutcomeRows.map((entry) => entry.agentId).sort(),
          );
          for (const row of agentOutcomeRows) {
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
