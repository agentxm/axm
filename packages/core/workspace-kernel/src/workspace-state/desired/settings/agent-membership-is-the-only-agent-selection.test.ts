import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { SettingsSchema } from "./schema.js";

/** Decodes the way the workspace reads its settings files: excess keys are errors. */
const decodeSettings = (input: unknown) =>
  Schema.decodeUnknownEffect(SettingsSchema)(input, { onExcessProperty: "error" });

const workspaceAgents = ["claude-code", "cursor"] as const;

const perEntrySelections = [
  {
    form: "sourced object",
    entry: { source: "@acme/mcps/context@^1.0.0", agents: ["claude-code"] },
    accepted: { source: "@acme/mcps/context@^1.0.0" },
  },
  {
    form: "inline command",
    entry: {
      connection: { transport: "stdio", command: "node", args: ["server.js"] },
      agents: ["claude-code"],
    },
    accepted: { connection: { transport: "stdio", command: "node", args: ["server.js"] } },
  },
  {
    form: "inline url",
    entry: {
      connection: { transport: "sse", url: "https://mcp.example.com/sse" },
      agents: ["claude-code"],
    },
    accepted: { connection: { transport: "sse", url: "https://mcp.example.com/sse" } },
  },
] as const;

describe("Per-entry agent selection is refused", () => {
  it.effect.each(perEntrySelections)(
    "an MCP $form entry declaring its own agent subset is rejected naming the key",
    (row) =>
      Effect.gen(function* () {
        const failure = yield* decodeSettings({
          agents: [...workspaceAgents],
          mcpServers: { demo: row.entry },
        }).pipe(Effect.flip);

        expect(String(failure)).toContain("agents");
        expect(String(failure)).toContain("demo");

        const accepted = yield* decodeSettings({
          agents: [...workspaceAgents],
          mcpServers: { demo: row.accepted },
        });
        expect(accepted.agents).toEqual([...workspaceAgents]);
        expect(JSON.stringify(accepted.mcpServers?.["demo"])).not.toContain('"agents"');
      }),
  );
});
