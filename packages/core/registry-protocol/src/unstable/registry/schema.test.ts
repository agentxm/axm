import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { CompanionPackageSchema } from "@agentxm/extension-model/unstable/package-urls";
import { companionPackageToPackageUrlParts, packagesToPackageUrlParts } from "./schema.js";

describe("companion package identities", () => {
  it("preserves the registry order and treats absent packages as an empty collection", () => {
    const companion = Schema.decodeUnknownSync(CompanionPackageSchema);
    const first = companion({ purl: "pkg:npm/example" });
    const second = companion({ purl: "pkg:pypi/other" });
    expect(Option.getOrUndefined(companionPackageToPackageUrlParts(first))).toMatchObject({
      type: "npm",
      name: "example",
    });
    expect(packagesToPackageUrlParts([second, first]).map((part) => part.name)).toEqual([
      "other",
      "example",
    ]);
    expect(packagesToPackageUrlParts(undefined)).toEqual([]);
  });
});
