import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { makeConfigurationFixture, type ConfigurationFixture } from "../testing.js";
import { runMcpAdoption } from "../inline-mcp/test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/adopt/adoption-reaches-every-configured-agent",
  title: "An imported MCP connection is adopted once and reaches every configured agent",
  statement:
    "When an MCP connection found in one agent's native configuration is explicitly adopted with mcps adopt, AXM shall record it once without an agent subset and shall report every native target it will write in preview and apply.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "agent-interoperability"],
  boundaryRationale:
    "Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "cli/mcps/inline-lifecycle-is-idempotent",
    "cli/mcps/projects-to-every-configured-agent",
    "cli/sync/realizes-desired-state",
    "packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts",
  ],
  supersedes: ["cli/mcps/import/adoption-reaches-every-configured-agent"],
  assumptions: [
    "Claude Code and Cursor keep distinct project-scope MCP configuration files, so a server present in one file and absent from the other observes adoption reaching a second agent.",
  ],
  openQuestions: [],
});

const CLAUDE_CODE_CONFIG = ".mcp.json";
const CURSOR_CONFIG = ".cursor/mcp.json";

const settingsEntry = (fixture: ConfigurationFixture, name: string): unknown => {
  const settings: unknown = JSON.parse(fixture.readFile("axm.json"));
  if (typeof settings !== "object" || settings === null || !("mcpServers" in settings)) {
    throw new Error("Expected axm.json with an mcpServers map");
  }
  const servers = settings.mcpServers;
  if (typeof servers !== "object" || servers === null || !(name in servers)) {
    throw new Error(`Expected axm.json to configure MCP connection ${name}`);
  }
  return Object.entries(servers).find(([key]) => key === name)?.[1];
};

const targetPaths = (operationResult: {
  readonly units: ReadonlyArray<{ readonly artifact?: { readonly targets?: unknown } }>;
}): ReadonlyArray<string> =>
  operationResult.units.flatMap((unit) => {
    const targets = unit.artifact?.targets;
    return Array.isArray(targets)
      ? targets.flatMap((target: unknown) =>
          typeof target === "object" && target !== null && "path" in target
            ? [String(target.path)]
            : [],
        )
      : [];
  });

/**
 * What the next reconciliation then writes is stated over the reconciliation
 * itself, which a feature package may not import: the row "an imported server
 * reaches every configured agent, not only the one that declared it" in
 * `cli/mcps/projects-to-every-configured-agent` imports a server declared in
 * one agent's file, syncs, and finds it in both.
 */
describe("Importing a natively configured MCP connection", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect(
    "import records the server once, without an agent subset, on the same targets it previewed",
    () => {
      const fixture = makeConfigurationFixture({
        settings: { agents: ["claude-code", "cursor"] },
        files: {
          [CURSOR_CONFIG]: `${JSON.stringify(
            { mcpServers: { demo: { command: "node", args: ["server.js"] } } },
            null,
            2,
          )}\n`,
        },
      });
      cleanups.push(fixture.cleanup);
      return fixture
        .provide(
          Effect.gen(function* () {
            const previewed = yield* runMcpAdoption("preview");

            expect(previewed).toMatchObject({
              outcome: "previewed",
              operationResult: { name: "Adopt MCP connections" },
            });
            expect(fs.existsSync(path.join(fixture.root, CLAUDE_CODE_CONFIG))).toBe(false);

            const applied = yield* runMcpAdoption("apply");

            expect(applied).toMatchObject({
              outcome: "applied",
              operationResult: { name: "Adopt MCP connections" },
            });
            expect(targetPaths(applied.operationResult)).toEqual(
              targetPaths(previewed.operationResult),
            );
            expect(targetPaths(applied.operationResult)).toContain(CURSOR_CONFIG);
            const entry = settingsEntry(fixture, "demo");
            expect(entry).toMatchObject({
              connection: { transport: "stdio", command: "node", args: ["server.js"] },
            });
            expect(JSON.stringify(entry)).not.toContain('"agents"');
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
  it.effect("imports OpenCode's nested symbolic headers and reports both configured agents", () => {
    const before = JSON.stringify({
      mcp: {
        timeout: { startup: 45000 },
        servers: {
          demo: {
            type: "remote",
            url: "https://example.test/mcp",
            headers: { Authorization: "Bearer {env:TOKEN}" },
          },
        },
      },
      model: "foreign-model",
    });
    const fixture = makeConfigurationFixture({
      settings: { agents: ["opencode", "cursor"] },
      files: { "opencode.json": before },
    });
    cleanups.push(fixture.cleanup);
    return fixture
      .provide(
        Effect.gen(function* () {
          const previewed = yield* runMcpAdoption("preview");
          expect(previewed.outcome).toBe("previewed");
          expect(fixture.readFile("opencode.json")).toBe(before);
          expect(targetPaths(previewed.operationResult)).toContain("opencode.json");
          expect(targetPaths(previewed.operationResult)).toContain(CURSOR_CONFIG);
          const applied = yield* runMcpAdoption("apply");
          expect(applied.outcome).toBe("applied");
          expect(settingsEntry(fixture, "demo")).toMatchObject({
            connection: {
              transport: "streamable-http",
              url: "https://example.test/mcp",
              headers: { Authorization: { template: ["Bearer ", { env: "TOKEN" }] } },
            },
          });
          expect(fixture.readFile("opencode.json")).toContain("{env:TOKEN}");
          expect(fixture.readFile("opencode.json")).toContain("foreign-model");
          expect(fixture.readFile("opencode.json")).toContain("45000");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
