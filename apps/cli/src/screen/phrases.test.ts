import { describe, expect, it } from "vitest";

import { interruptionPhrase, verdictFacts } from "./phrases.js";

describe("human vocabulary", () => {
  it("keeps interruption outcomes distinct, with the consequence apart from the claim", () => {
    expect(interruptionPhrase("SIGINT", "restored")).toEqual({
      claim: "Interrupted",
      consequence: "changes rolled back",
    });
    expect(interruptionPhrase("SIGTERM", "retained")).toEqual({
      claim: "Terminated",
      consequence: "partial work kept",
    });
    expect(interruptionPhrase("SIGINT", "unknown")).toEqual({
      claim: "Interrupted",
      consequence: "couldn't confirm which changes were made",
    });
    expect(verdictFacts(interruptionPhrase("SIGINT", "untouched"), ["exit 130"])).toEqual([
      "no changes made",
      "exit 130",
    ]);
  });
});
