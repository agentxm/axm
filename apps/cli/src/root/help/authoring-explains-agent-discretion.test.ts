import { describe, expect, it } from "@effect/vitest";

import { HELP_TOPICS } from "../../__generated__/help-topics.js";

describe("Authoring help for skills and instructions", () => {
  const topic = HELP_TOPICS.authoring.replace(/\s+/gu, " ");

  it("gives a reader without the engineering pack a reason to prescribe or leave open a method", () => {
    expect(topic).toContain("order or method affects that result");
    expect(topic).toContain("examples where the agent can choose an equally sound approach");
  });

  it("offers the canonical principle to a reader with the optional pack", () => {
    expect(topic).toContain("optional `@agentxm/packs/agent-extension-engineering`");
    expect(topic).toContain(
      "axm knowledge concepts get '@agentxm/knowledge/agent-extension-engineering#principles/preserve-agent-judgment'",
    );
  });
});
