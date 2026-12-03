import { describe, expect, it } from "vitest";
import * as Result from "effect/Result";
import { parseConceptRef } from "./concept-ref.js";

describe("Knowledge concept identity", () => {
  it("rejects concept IDs that traverse out of the bundle", () => {
    const invalidInputs = [
      "@agentxm/knowledge/platform#../secret",
      "@agentxm/knowledge/platform#guides%5Cstart",
    ];

    for (const input of invalidInputs) {
      expect(Result.isFailure(parseConceptRef(input)), input).toBe(true);
    }
  });
});
