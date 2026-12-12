import { describe, expect, it } from "@effect/vitest";
import { expectTypeOf } from "vitest";
import * as Option from "effect/Option";

import { decodeVersionSync } from "./version-constraints.js";
import { selectVersion } from "./version-selection.js";

describe("selectVersion", () => {
  it("returns the maximum version regardless of publication order", () => {
    const versions = ["1.0.0", "2.0.0", "1.5.0"].map((version, index) => ({
      version: decodeVersionSync(version),
      index,
    }));
    const selected = Option.getOrThrow(selectVersion(versions));
    expectTypeOf(selected).toEqualTypeOf<(typeof versions)[number]>();
    expectTypeOf<[{ version: string }]>().not.toExtend<Parameters<typeof selectVersion>[0]>();
    expect(selected).toEqual({ version: "2.0.0", index: 1 });
  });
});
