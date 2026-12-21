import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { makeConfigurationFixture, type ConfigurationFixture } from "../testing.js";
import { runMcpAdoption } from "../inline-mcp/test-helpers.js";

const nativeConfig = (server: Readonly<Record<string, unknown>>): string =>
  `${JSON.stringify({ mcpServers: { demo: server } }, null, 2)}\n`;

describe("MCP connection adoption preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const fixtureWith = (
    agents: ReadonlyArray<string>,
    files: Readonly<Record<string, string>>,
  ): ConfigurationFixture => {
    const fixture = makeConfigurationFixture({ settings: { agents: [...agents] }, files });
    cleanups.push(fixture.cleanup);
    return fixture;
  };

  it.effect("a previewed adoption of an unmanaged server changes no protected state", () => {
    const fixture = fixtureWith(["claude-code"], {
      ".mcp.json": nativeConfig({ command: "node", args: ["server.js"] }),
    });
    const before = fixture.snapshot();
    return fixture
      .provide(
        Effect.gen(function* () {
          const previewed = yield* runMcpAdoption("preview");

          expect(previewed).toMatchObject({
            outcome: "previewed",
            operationResult: {
              name: "Adopt MCP connections",
              units: [expect.objectContaining({ label: "Adopt 1 MCP connection", state: "ready" })],
            },
          });
          expect(fixture.snapshot()).toEqual(before);
          expect(fixture.readFile("axm.json")).not.toContain("demo");
          expect(fixture.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("a previewed adoption reports a conflicting candidate and changes nothing", () => {
    const fixture = fixtureWith(["claude-code", "cursor"], {
      ".mcp.json": nativeConfig({ command: "node", args: ["one.js"] }),
      ".cursor/mcp.json": nativeConfig({ command: "node", args: ["two.js"] }),
    });
    const before = fixture.snapshot();
    return fixture
      .provide(
        Effect.gen(function* () {
          const previewed = yield* runMcpAdoption("preview");

          expect(previewed).toMatchObject({
            outcome: "blocked",
            operationResult: {
              name: "Adopt MCP connections",
              blocking: {
                class: "precondition-unmet",
                subject: "demo",
                causeCode: "conflict",
              },
              units: [expect.objectContaining({ label: "demo", state: "blocked" })],
            },
          });
          expect(previewed.candidate.preflight.conflicts).toHaveLength(1);
          expect(fixture.snapshot()).toEqual(before);
          expect(fixture.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
