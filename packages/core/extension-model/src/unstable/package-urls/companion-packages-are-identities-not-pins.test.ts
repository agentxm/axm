import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { CompanionPackageSchema, PackageIdentityPurlSchema } from "./index.js";

const decodeIdentity = Schema.decodeUnknownEffect(PackageIdentityPurlSchema);
const decodeCompanion = Schema.decodeUnknownEffect(CompanionPackageSchema);

describe("Companion package identities", () => {
  it.effect.each([
    { purl: "pkg:npm/example", form: "a bare ecosystem package" },
    { purl: "pkg:npm/%40scope/example", form: "a scoped package with an encoded namespace" },
    {
      purl: "pkg:swift/example.com/agentxm/example-tinyflags-swift",
      form: "a package with a namespace path",
    },
  ] as const)("accepts $form unchanged", ({ purl }) =>
    Effect.gen(function* () {
      expect(yield* decodeIdentity(purl)).toBe(purl);
    }),
  );

  it.effect(
    "a version-bearing package reference is refused with guidance toward the compatibility range",
    () =>
      Effect.gen(function* () {
        const failure = yield* decodeIdentity("pkg:npm/example@1.2.3").pipe(Effect.flip);
        expect(String(failure)).toContain("identities, not pins");
        expect(String(failure)).toContain("versionRange");
      }),
  );

  it.effect("a version-bearing companion declaration is refused as a whole", () =>
    Effect.gen(function* () {
      const failure = yield* decodeCompanion({ purl: "pkg:pypi/tinyflags@0.1.0" }).pipe(
        Effect.flip,
      );
      expect(String(failure)).toContain("identities, not pins");
    }),
  );

  it.effect("an identity-only declaration carries no compatibility range", () =>
    Effect.gen(function* () {
      const companion = yield* decodeCompanion({ purl: "pkg:npm/example" });
      expect(companion.purl).toBe("pkg:npm/example");
      expect(companion.versionRange).toBeUndefined();
    }),
  );
});
