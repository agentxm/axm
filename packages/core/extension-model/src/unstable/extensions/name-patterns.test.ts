import { describe, expect, it } from "vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import { expandGlob, expandGlobs, matchesPattern, isGlobPattern } from "./name-patterns.js";

const PROPERTY_OPTIONS = { numRuns: 500, seed: 0x41584d };

const referenceMatches = (pattern: string, name: string): boolean => {
  const memo = new Map<string, boolean>();
  const visit = (patternIndex: number, nameIndex: number): boolean => {
    const key = `${patternIndex}:${nameIndex}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    if (patternIndex === pattern.length) return nameIndex === name.length;

    const token = pattern[patternIndex];
    const result =
      token === "*"
        ? visit(patternIndex + 1, nameIndex) ||
          (nameIndex < name.length && visit(patternIndex, nameIndex + 1))
        : nameIndex < name.length &&
          token === name[nameIndex] &&
          visit(patternIndex + 1, nameIndex + 1);
    memo.set(key, result);
    return result;
  };
  return visit(0, 0);
};

describe("extension name patterns", () => {
  it("keeps matching case sensitive and anchors both ends", () => {
    expect(expandGlob("inspect", ["inspect", "Inspect", "inspect-more", "pre-inspect"])).toEqual([
      "inspect",
    ]);
  });
  it("keeps input order when multiple globs select the same names", () => {
    const names = ["review", "pre-commit", "preview", "test"];
    const patterns = ["pre*", "*view", "test"].filter(isGlobPattern);
    expect(expandGlobs(patterns, names)).toEqual(["review", "pre-commit", "preview"]);
  });
  fastCheckIt.prop(
    {
      pattern: FastCheck.string({ maxLength: 20 }),
      names: FastCheck.array(FastCheck.string({ maxLength: 30 }), { maxLength: 20 }),
    },
    PROPERTY_OPTIONS,
  )("agrees with a dynamic-programming wildcard oracle", ({ pattern, names }) => {
    expect(expandGlob(pattern, names)).toEqual(
      names.filter((name) => referenceMatches(pattern, name)),
    );
    for (const name of names) {
      expect(matchesPattern(pattern, name)).toBe(referenceMatches(pattern, name));
    }
  });
});
