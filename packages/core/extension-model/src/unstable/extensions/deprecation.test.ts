import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";

import { DeprecationViewSchema } from "./deprecation.js";

const deprecatedAt = "2026-08-15T20:00:00.000Z";
const decode = Schema.decodeUnknownSync(DeprecationViewSchema);

describe("deprecation reason guidance", () => {
  it("requires a reason and accepts a concealed successor", () => {
    expect(() => decode({ deprecatedAt, message: "Notes." })).toThrow();
    expect(() =>
      decode({
        deprecatedAt,
        reason: "superseded",
        replacement: { status: "unavailable" },
      }),
    ).not.toThrow();
  });
});
