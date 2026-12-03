import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import { SourceNamespaceSchema, SourceSubPathSchema } from "./types.js";

describe("source types", () => {
  it("rejects namespace traversal", () => {
    expect(() => Schema.decodeUnknownSync(SourceNamespaceSchema)("group/../repo")).toThrow();
  });

  it.each(["..", "a/..", "a/../b", "a\n/.."])(
    "rejects subpath traversal segments in %j",
    (value) => {
      expect(() => Schema.decodeUnknownSync(SourceSubPathSchema)(value)).toThrow();
    },
  );
});
