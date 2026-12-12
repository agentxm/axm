import * as Option from "effect/Option";
import { assert, describe, expect, it } from "vitest";
import {
  formatRegistrySourcePatternParts,
  formatRegistrySourceRef,
  parseRegistrySourcePatternParts,
  parseRegistrySourceRef,
  parseSourceQualifiedRegistrySourcePatternParts,
} from "./registry-source.js";

describe("parseSourceQualifiedRegistrySourcePatternParts", () => {
  it("preserves an explicit Registry source and version constraint", () => {
    expect(
      parseSourceQualifiedRegistrySourcePatternParts("internal:@acme/skills/reviewer@^1.2.3"),
    ).toEqual({
      owner: "@acme",
      type: "skills",
      name: "reviewer",
      versionRange: "^1.2.3",
      sourceName: Option.some("internal"),
    });
  });
});

describe("Registry patterns and references", () => {
  it("allows partial patterns while requiring a complete name for a reference", () => {
    const locator = "@acme/skills";
    expect(parseRegistrySourceRef(locator)).toBeUndefined();
    const pattern = parseRegistrySourcePatternParts(locator);
    assert(pattern !== undefined);
    expect(formatRegistrySourcePatternParts(pattern)).toBe(locator);
  });

  it("round-trips the identity and constraint independently of the configured registry", () => {
    const ref = parseRegistrySourceRef("internal:@acme/skills/review@^1.0.0");
    assert(ref !== undefined);
    expect(formatRegistrySourceRef(ref)).toBe("@acme/skills/review@^1.0.0");
  });
});
