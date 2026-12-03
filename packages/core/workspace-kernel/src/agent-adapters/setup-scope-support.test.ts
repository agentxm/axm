import { describe, expect, it } from "vitest";
import { setupScopeSupport } from "./setup-scope-support.js";

const category = (
  support: ReturnType<typeof setupScopeSupport>,
  type: ReturnType<typeof setupScopeSupport>[number]["type"],
) => support.find((candidate) => candidate.type === type);

describe("setupScopeSupport", () => {
  it("distinguishes native Skill scope support from a verified scoped destination", () => {
    expect(
      category(setupScopeSupport(["cursor", "claude-code"], "user"), "skill")?.outcomes,
    ).toEqual([
      expect.objectContaining({
        agentId: "cursor",
        status: "refused",
        reasonCode: "scope-not-modeled",
      }),
      expect.objectContaining({ agentId: "claude-code", status: "supported" }),
    ]);
    expect(category(setupScopeSupport(["cursor"], "project"), "skill")?.outcomes).toEqual([
      expect.objectContaining({ agentId: "cursor", status: "supported" }),
    ]);
  });
});
