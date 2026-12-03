/**
 * Minimum-release-age window parsing: a unit read wrongly would silently
 * shorten or lengthen the window every resolution enforces.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";

import { parseMinimumReleaseAge } from "./release-age-policy.js";

describe("minimum release age", () => {
  it.effect("parses duration strings", () =>
    Effect.gen(function* () {
      expect(Duration.toMillis(yield* parseMinimumReleaseAge("24h"))).toBe(86_400_000);
      expect(Duration.toMillis(yield* parseMinimumReleaseAge("1440m"))).toBe(86_400_000);
    }),
  );
});
