import { describe, expect, it } from "vitest";
import { setupScopeSupport } from "./setup-scope-support.js";

const category = (
  support: ReturnType<typeof setupScopeSupport>,
  type: ReturnType<typeof setupScopeSupport>[number]["type"],
) => support.find((candidate) => candidate.type === type);

describe("setupScopeSupport", () => {
  it("retains support for a primary instruction path selected by the agent profile", () => {
    expect(category(setupScopeSupport(["deepagents"], "user"), "rule")?.outcomes).toContainEqual(
      expect.objectContaining({ agentId: "deepagents", status: "supported" }),
    );
  });

  it("keeps Grok Build CLI user instruction readers separate from AXM destinations", () => {
    const agents = ["cursor", "grok-cli"];
    expect(category(setupScopeSupport(agents, "user"), "rule")?.outcomes).toEqual([
      expect.objectContaining({ target: "workspace", status: "supported" }),
      expect.objectContaining({ agentId: "cursor", status: "project-only" }),
      expect.objectContaining({
        agentId: "grok-cli",
        status: "refused",
        reasonCode: "scope-not-modeled",
      }),
    ]);
    expect(category(setupScopeSupport(agents, "project"), "rule")?.outcomes).toEqual([
      expect.objectContaining({ target: "workspace", status: "supported" }),
      expect.objectContaining({ agentId: "cursor", status: "supported" }),
      expect.objectContaining({ agentId: "grok-cli", status: "supported" }),
    ]);
  });

  it("distinguishes native Skill scope support from a verified scoped destination", () => {
    expect(
      category(
        setupScopeSupport(["mimo-code", "cursor", "grok-cli", "claude-code"], "user"),
        "skill",
      )?.outcomes,
    ).toEqual([
      expect.objectContaining({
        agentId: "mimo-code",
        status: "refused",
        reasonCode: "scope-not-modeled",
      }),
      expect.objectContaining({ agentId: "cursor", status: "supported" }),
      expect.objectContaining({ agentId: "grok-cli", status: "supported" }),
      expect.objectContaining({ agentId: "claude-code", status: "supported" }),
    ]);
    expect(category(setupScopeSupport(["cursor"], "project"), "skill")?.outcomes).toEqual([
      expect.objectContaining({ agentId: "cursor", status: "supported" }),
    ]);
  });
});
