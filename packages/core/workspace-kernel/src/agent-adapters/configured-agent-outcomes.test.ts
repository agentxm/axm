import { describe, expect, it } from "@effect/vitest";
import { configuredAgentLifecycleOutcomes } from "./configured-agent-outcomes.js";

describe("configuredAgentLifecycleOutcomes", () => {
  it("reports a configured agent whose projection is not observed as missing", () => {
    expect(
      configuredAgentLifecycleOutcomes({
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
