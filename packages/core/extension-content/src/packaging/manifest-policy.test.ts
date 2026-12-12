import { describe, expect, it } from "@effect/vitest";
import { exactVersion, extensionName, handle } from "../test-helpers.js";
import { expectTypeOf } from "vitest";
import { manifestSchemaForType, validateDeclaredManifestAlignment } from "../index.js";

it("selects a manifest schema without losing the requested kind", () => {
  const schema = manifestSchemaForType("skill");
  expectTypeOf<typeof schema.Type.type>().toEqualTypeOf<"skill">();
  expectTypeOf<"other">().not.toExtend<Parameters<typeof manifestSchemaForType>[0]>();
});

describe("validateDeclaredManifestAlignment", () => {
  it("fails on declared/manifest mismatch", () => {
    const result = validateDeclaredManifestAlignment(
      {
        owner: handle("@acme"),
        type: "skill",
        name: extensionName("code-review"),
        version: exactVersion("1.0.0"),
      },
      {
        owner: handle("@acme"),
        type: "skill",
        name: extensionName("other"),
        version: exactVersion("2.0.0"),
      },
    );

    expect(result._tag).toBe("Failure");
    if (result._tag === "Failure") {
      expect(result.failure.code).toBe("declared_manifest_mismatch");
      expect(result.failure.detail).toContain("name");
      expect(result.failure.detail).toContain("version");
    }
  });
});
