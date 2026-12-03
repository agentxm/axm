import * as Option from "effect/Option";
import * as semver from "semver";
import { describe, expect } from "@effect/vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import { exactVersion } from "../test-helpers.js";

import { resolveVersionInRange } from "./version-constraints.js";

const versionArbitrary = FastCheck.record({
  major: FastCheck.integer({ min: 0, max: 8 }),
  minor: FastCheck.integer({ min: 0, max: 12 }),
  patch: FastCheck.integer({ min: 0, max: 20 }),
}).map(({ major, minor, patch }) => `${major}.${minor}.${patch}`);

describe("resolveVersionInRange", () => {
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
    const actual = resolveVersionInRange(
      versions.map((version) => ({ version: exactVersion(version) })),
      Option.some(range),
    );
    expect(Option.getOrNull(actual)?.version ?? null).toBe(expected);
  });
});
