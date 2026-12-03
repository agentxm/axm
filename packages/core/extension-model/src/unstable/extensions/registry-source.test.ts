import * as Option from "effect/Option";
import { describe, expect, it } from "vitest";
import { parseSourceQualifiedRegistrySourcePatternParts } from "./registry-source.js";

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
