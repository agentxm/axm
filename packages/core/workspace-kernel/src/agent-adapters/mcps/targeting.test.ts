import { describe, expect, it } from "@effect/vitest";
import { groupConfiguredMcpTargets } from "./targeting.js";

describe("MCP target grouping", () => {
  it("groups configured consumers by their shared physical target and skips agents without a writer", () => {
    const groups = groupConfiguredMcpTargets({
      agentIds: ["unknown-agent", "amp", "claude-code", "github-copilot-cli", "codex", "cursor"],
      scope: "project",
    });

    expect(
      groups.map((group) => ({
        path: group.path,
        agentIds: group.members.map((member) => member.agentId),
      })),
    ).toEqual([
      { path: ".mcp.json", agentIds: ["claude-code", "github-copilot-cli"] },
      { path: ".codex/config.toml", agentIds: ["codex"] },
      { path: ".cursor/mcp.json", agentIds: ["cursor"] },
    ]);
  });
});
