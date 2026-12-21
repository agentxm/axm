import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";

import { parseCheckSelection } from "../index.js";

describe("Selected local assessments", () => {
  it("requests all four categories only when the selection is omitted", () => {
    expect(Result.getOrThrow(parseCheckSelection(undefined))).toEqual([
      "compatibility",
      "ownership",
      "lint",
      "convergence",
    ]);
    expect(Result.getOrThrow(parseCheckSelection("lint"))).toEqual(["lint"]);
  });

  it("preserves selected order while sharing duplicate assessments", () => {
    expect(Result.getOrThrow(parseCheckSelection("convergence, ownership,convergence"))).toEqual([
      "convergence",
      "ownership",
    ]);
  });

  it("rejects invalid subsets rather than silently running a different check", () => {
    for (const input of [
      "",
      " ",
      ",",
      "lint,",
      ",lint",
      "lint,,ownership",
      "health",
      "lint,health",
    ]) {
      const result = parseCheckSelection(input);
      expect(Result.isFailure(result), input).toBe(true);
      if (Result.isFailure(result)) {
        expect(result.failure._tag).toBe("InvalidCheckSelection");
      }
    }
  });
});
