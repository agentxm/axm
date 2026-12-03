import { describe, expect, it } from "@effect/vitest";
import { resolveInstructionTarget } from "./instructions.js";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";

describe("resolveInstructionTarget", () => {
  it("treats an own-file convention matching the canonical source as native", () => {
    expect(
      resolveInstructionTarget({
        instructions: AGENT_DESCRIPTORS["claude-code"].instructions,
        sourceFileName: "CLAUDE.md",
        symlinkSupported: true,
      }),
    ).toEqual({ action: "native", mechanism: "native", relativeTarget: "CLAUDE.md" });
  });
});
