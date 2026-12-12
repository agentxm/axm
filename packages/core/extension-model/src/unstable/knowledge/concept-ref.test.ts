import { describe, expect, it } from "vitest";
import * as Result from "effect/Result";
import { formatConceptRef, parseConceptRef } from "./index.js";

describe("Knowledge concept identity", () => {
  it("preserves nested concept IDs across compact and URL spellings", () => {
    const ref = { bundle: "@acme/knowledge/guide", conceptId: "intro/first step" };
    expect(formatConceptRef(ref)).toBe("@acme/knowledge/guide#intro%2Ffirst%20step");
    const url = formatConceptRef(ref, "url");
    expect(url).toBe("https://agentxm.ai/@acme/knowledge/guide/concepts/intro/first%20step");
    expect(parseConceptRef(url)).toEqual(Result.succeed(ref));
    expect(parseConceptRef(formatConceptRef(ref))).toEqual(Result.succeed(ref));
  });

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
