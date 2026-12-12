import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import { defineSpecification } from "@agentxm/specification-metadata";

import { parseCheckSelection } from "../index.js";

export const specification = defineSpecification({
  requirement: "cli/check/selects-explicit-assessments",
  title: "Local checks assess exactly the requested categories",
  statement:
    "A local check shall request compatibility, ownership, lint and convergence by default, accept an explicit nonempty subset of those categories, reject unknown or empty categories, and share duplicate category work without adding unrequested assessments.",
  class: "functional",
  role: "experience",
  goals: ["machine-automation", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "The assessment selector is evaluated directly; CLI parsing, workspace observations and actual assessment execution require separate boundary evidence.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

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
