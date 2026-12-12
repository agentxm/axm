import { describe, expect, it } from "@effect/vitest";
import { exactVersion, extensionName, handle } from "../test-helpers.js";
import { expectTypeOf } from "vitest";
import * as Schema from "effect/Schema";
import { manifestSchemaForType, validateDeclaredManifestAlignment } from "../index.js";

it("selects a manifest schema without losing the requested kind", () => {
  const schema = manifestSchemaForType("skill");
  const decode = Schema.decodeUnknownSync(schema);
  const input = { owner: "@acme", name: "review", version: "1.0.0" };
  const manifest = decode({ ...input, type: "skill" });
  expect(manifest.type).toBe("skill");
  expectTypeOf(manifest.type).toEqualTypeOf<"skill">();
  expect(() => decode({ ...input, type: "pack" })).toThrow();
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
