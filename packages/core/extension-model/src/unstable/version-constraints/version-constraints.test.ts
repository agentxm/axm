import { resolveVersionEntry } from "./version-selection.js";
import * as Option from "effect/Option";
import * as semver from "semver";
import { describe, expect, it } from "@effect/vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import { exactVersion } from "../test-helpers.js";

import {
  decodeVersionRangeOption,
  isExactVersionRequest,
  isValidVersionRange,
} from "./version-constraints.js";

const versionArbitrary = FastCheck.record({
  major: FastCheck.integer({ min: 0, max: 8 }),
  minor: FastCheck.integer({ min: 0, max: 12 }),
  patch: FastCheck.integer({ min: 0, max: 20 }),
}).map(({ major, minor, patch }) => `${major}.${minor}.${patch}`);

describe("version requests", () => {
  it("accepts a range without treating it as an exact pin", () => {
    expect(isExactVersionRequest("1.2.3")).toBe(true);
    expect(isExactVersionRequest("^1.2.3")).toBe(false);
    expect(isValidVersionRange("^1.2.3")).toBe(true);
    expect(decodeVersionRangeOption("^1.2.3")).toEqual(Option.some("^1.2.3"));
    expect(isValidVersionRange("latest")).toBe(false);
    expect(decodeVersionRangeOption("latest")).toEqual(Option.none());
  });

  it("allows a wildcard in a semver query while requiring an explicit manifest range", () => {
    expect(isValidVersionRange("")).toBe(true);
    expect(decodeVersionRangeOption("")).toEqual(Option.none());
  });
});

describe("resolveVersionEntry", () => {
  fastCheckIt.prop(
    {
      versions: FastCheck.uniqueArray(versionArbitrary, {
        minLength: 1,
        maxLength: 30,
        selector: (version) => version,
      }),
      range: FastCheck.constantFrom("*", "^1.0.0", "^2.0.0", ">=1.0.0 <5.0.0", "~3.2.0"),
    },
    { numRuns: 250, seed: 0x41584d },
  )("agrees with semver.maxSatisfying regardless of publication order", ({ versions, range }) => {
    const expected = semver.maxSatisfying(versions, range);
    const actual = resolveVersionEntry(
      versions.map((version) => ({ version: exactVersion(version) })),
      Option.some(range),
    );
    expect(Option.getOrNull(actual)?.version ?? null).toBe(expected);
  });
});
