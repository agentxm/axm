import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";

import { applySync, makeSyncFixture } from "../testing/sync-fixture.js";

describe("Agent configuration failure", () => {
  it.effect.each([
    { agent: "claude-code", key: "AXM_CLAUDE_SKILLS_DIR" },
    { agent: "gemini-cli", key: "AXM_GEMINI_CLI_SKILLS_DIR" },
  ])("blocks $agent reconciliation without changing files", ({ agent, key }) => {
    const sourceError = new ConfigProvider.SourceError({ message: "source unavailable" });
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: [agent] },
      files: { ".claude/skills/keep/SKILL.md": "Keep this user-authored content." },
      configureConfigProvider: (original) =>
        ConfigProvider.make((path) =>
          path[0] === key ? Effect.fail(sourceError) : original.load(path),
        ),
    });
    return Effect.gen(function* () {
      const before = workspace.snapshot();
      const homeBefore = workspace.homeSnapshot();
      const failure = yield* workspace.provide(applySync()).pipe(Effect.flip);
      expect(failure).toMatchObject({ _tag: "ConfigError", cause: sourceError });
      expect(workspace.snapshot()).toEqual(before);
      expect(workspace.homeSnapshot()).toEqual(homeBefore);
    }).pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });

  it.effect(
    "blocks reconciliation of an MCP server whose native file is not a configuration map",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          mcpServers: {
            demo: { connection: { transport: "stdio", command: "node", args: ["server.js"] } },
          },
        },
        files: { ".mcp.json": "[]\n" },
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            const before = workspace.snapshot();
            const failure = yield* applySync().pipe(Effect.flip);
            expect(failure).toMatchObject({ _tag: "McpConfigInvalid" });
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(workspace.cleanup)));
    },
  );
});
