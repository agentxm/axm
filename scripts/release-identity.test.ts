import { describe, expect, it } from "vitest";

import { requireStableVersion } from "./release-identity.js";

describe("release identity", () => {
  it("requires stable publication versions", () => {
    expect(requireStableVersion("0.35.0")).toBe("0.35.0");
    for (const invalid of ["1.2.3-beta.1", "1.2.3+build.7"]) {
      expect(() => requireStableVersion(invalid)).toThrow(
        "Expected a stable release version in major.minor.patch form.",
      );
    }
  });
});
