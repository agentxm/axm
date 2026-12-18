import { describe, expect, it } from "@effect/vitest";
import { deriveAgentOutputStatuses } from "./agent-output-statuses.js";

describe("deriveAgentOutputStatuses", () => {
  it("reports a configured agent whose projection is not observed as missing", () => {
    expect(
      deriveAgentOutputStatuses({
        type: "mcp-server",
        name: "docs",
        agentIds: ["claude-code", "codex"],
        scope: "project",
        state: "current",
        installed: true,
        targetState: "enabled",
        observedAgentIds: ["claude-code"],
      }),
    ).toMatchObject([
      { agentId: "claude-code", outcome: "current" },
      { agentId: "codex", outcome: "failed", reasonCode: "projection-missing" },
    ]);
  });
});
