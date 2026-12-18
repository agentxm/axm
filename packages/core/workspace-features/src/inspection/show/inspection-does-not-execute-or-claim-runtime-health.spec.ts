import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";
import { vi } from "vitest";
import { LocalInspection } from "../index.js";
import { makeInspectionFixture } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/inspection-does-not-execute-or-claim-runtime-health",
  title: "MCP inspection is passive and distinguishes runtime evidence",
  statement:
    "AXM MCP inspection shall report configuration, managed output and readiness separately from runtime, leave runtime not checked, and describe host actions without launching a process, contacting the server, resolving credential values or mutating configuration.",
  class: "functional",
  role: "interface",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundaryRationale:
    "Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("passive MCP inspection", () => {
  const url = "https://example.test/mcp";
  for (const enabled of [true, false]) {
    it.effect(
      `checks each native reader and recommends only applicable host actions (enabled ${enabled})`,
      () => {
        const fixture = makeInspectionFixture({
          settings: {
            agents: ["claude-code", "github-copilot-cli", "codex"],
            mcpServers: {
              design: {
                connection: { transport: "streamable-http", url },
                auth: { type: "native-oauth" },
                enabled,
              },
            },
          },
          files: {
            ".mcp.json": JSON.stringify({ mcpServers: { design: { type: "http", url } } }),
            ".codex/config.toml": `[mcp_servers.design]\nenabled = ${enabled}\nurl = "${url}"\n`,
          },
        });
        const before = fixture.snapshot();
        return fixture
          .provide(
            Effect.gen(function* () {
              const document = yield* LocalInspection.query({
                selection: { kind: "all" },
                types: ["mcp-server"],
              });
              const item = document.items[0];
              expect(item?.mcp).toMatchObject({
                authentication: "Host-managed OAuth",
                runtime: "not-checked",
              });
              const outcomes = item?.agentOutputStatuses ?? [];
              expect(outcomes).toHaveLength(3);
              for (const agent of outcomes) {
                const matches = enabled || agent.agentId === "codex";
                expect(agent.outputCheck).toBe(matches ? "match" : "drift");
                expect(agent.outcome).toBe(matches ? "current" : "failed");
                if (!enabled) {
                  if (matches) expect(agent.manualActions).toEqual([]);
                  else
                    expect(agent.manualActions?.[0]).toContain(
                      "axm sync --type mcp-server --preview",
                    );
                } else {
                  const step =
                    agent.agentId === "codex"
                      ? "codex mcp login design"
                      : agent.agentId === "claude-code"
                        ? "/mcp in Claude Code and select design"
                        : "select design in github-copilot-cli";
                  expect(agent.manualActions?.[0]).toContain(step);
                }
              }
              expect(fixture.snapshot()).toEqual(before);
              expect(fixture.requests).toEqual([]);
            }),
          )
          .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
      },
    );
  }

  it.effect(
    "distinguishes host defaults from symbolic authorization without opening the environment",
    () => {
      const fixture = makeInspectionFixture({
        settings: {
          agents: ["claude-code"],
          mcpServers: {
            auto: { connection: { transport: "streamable-http", url } },
            work: {
              connection: {
                transport: "streamable-http",
                url,
                headers: { Authorization: { template: ["Bearer ", { env: "WORK_TOKEN" }] } },
              },
            },
          },
        },
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            const document = yield* LocalInspection.query({
              selection: { kind: "all" },
              types: ["mcp-server"],
            });
            const auth = Object.fromEntries(
              document.items.map((item) => [item.identity.name, item.mcp?.authentication]),
            );
            expect(auth).toEqual({
              auto: "Client defaults (server requirements unknown)",
              work: "Authorization from WORK_TOKEN",
            });
            expect(JSON.stringify(document.items)).not.toContain("login");
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );

  for (const connection of [
    {
      transport: "stdio",
      command: "axm-must-not-execute",
      env: { API_KEY: { env: "AXM_TEST_UNAVAILABLE_CREDENTIAL" } },
    },
    { transport: "streamable-http", url: "http://127.0.0.1:1/must-not-connect" },
  ]) {
    it.effect(`keeps ${connection.transport} runtime unchecked without invoking it`, () => {
      const fixture = makeInspectionFixture({
        settings: { agents: ["codex"], mcpServers: { probe: { connection } } },
      });
      const before = fixture.snapshot();
      const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
        throw new Error("Passive inspection attempted HTTP");
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            const document = yield* LocalInspection.query({
              selection: { kind: "identities", identities: ["probe"] },
              types: ["mcp-server"],
              agents: ["codex"],
            });
            const result = document.items[0];
            expect(result?.runtime.state).toBe("not-checked");
            expect(result?.agentOutputStatuses).toHaveLength(1);
            expect(result?.agentOutputStatuses[0]).toMatchObject({
              agentId: "codex",
              runtime: "not-checked",
              readiness: "blocked",
            });
            expect(result?.agentOutputStatuses[0]?.manualActions?.length).toBeGreaterThan(0);
            expect(fixture.snapshot()).toEqual(before);
            expect(fixture.requests).toEqual([]);
            expect(fetch).not.toHaveBeenCalled();
          }),
        )
        .pipe(
          Effect.provide(Layer.merge(NativePlatformTest, Layer.mock(ChildProcessSpawner, {}))),
          Effect.ensuring(
            Effect.sync(() => {
              fetch.mockRestore();
              fixture.cleanup();
            }),
          ),
        );
    });
  }
});
