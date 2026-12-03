import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { PackManifestSchema } from "./manifest-schema.js";

describe("PackManifestSchema", () => {
  const decode = Schema.decodeUnknownSync(PackManifestSchema);

  it("rejects pack-typed FQN keys (packs cannot depend on packs)", () => {
    const input = {
      owner: "@wayne",
      type: "pack",
      name: "utility-belt",
      version: "1.0.0",
      dependencies: { "@wayne/packs/other": "^1.0.0" },
    };
    expect(() => decode(input)).toThrow(/packs are not allowed/);
  });
});
