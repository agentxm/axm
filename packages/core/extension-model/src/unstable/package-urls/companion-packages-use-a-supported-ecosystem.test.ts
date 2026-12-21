import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { CompanionPackageSchema, VersRangeSchema } from "./index.js";

const decodeRange = Schema.decodeUnknownEffect(VersRangeSchema);
const decodeCompanion = Schema.decodeUnknownEffect(CompanionPackageSchema);

describe("Supported companion package ecosystems", () => {
  it.effect.each([
    { purl: "pkg:generic/cran/tinyflags", ecosystem: "generic" },
    { purl: "pkg:bogus/example", ecosystem: "bogus" },
  ] as const)(
    "refuses the unsupported package ecosystem $ecosystem by name",
    ({ purl, ecosystem }) =>
      Effect.gen(function* () {
        const failure = yield* decodeCompanion({ purl }).pipe(Effect.flip);
        expect(String(failure)).toContain(ecosystem);
      }),
  );

  it.effect("accepts a compatibility range in the concrete ecosystem pypi", () =>
    Effect.gen(function* () {
      const range = yield* decodeRange("vers:pypi/>=2.31.0");
      expect(range.scheme).toBe("pypi");
    }),
  );

  it.effect.each([
    { value: "vers:semver/>=1.0.0", flaw: "a generic version scheme", guidance: "generic schemes" },
    {
      value: "vers:madeup/>=1.0.0",
      flaw: "an unknown ecosystem",
      guidance: "not a known concrete package ecosystem",
    },
  ] as const)(
    "refuses a compatibility range naming $flaw with pointed guidance",
    ({ value, guidance }) =>
      Effect.gen(function* () {
        const failure = yield* decodeRange(value).pipe(Effect.flip);
        expect(String(failure)).toContain(guidance);
      }),
  );
});
