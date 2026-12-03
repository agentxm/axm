import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import { decodeVersionSync } from "./version-constraints.js";
import { selectVersion } from "./version-selection.js";

describe("selectVersion", () => {
  it("returns the maximum version regardless of publication order", () => {
    const versions = ["1.0.0", "2.0.0", "1.5.0"].map((version) => ({
      version: decodeVersionSync(version),
    }));
    expect(Option.getOrThrow(selectVersion(versions)).version).toBe("2.0.0");
  });
});
