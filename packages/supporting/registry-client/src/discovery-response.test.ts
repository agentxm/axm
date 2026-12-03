import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { DiscoveryPostDiscovery200 } from "./__generated__/registry-client.js";
import { refineDiscoveryResponse } from "./discovery-response.js";

const registrySource = { type: "registry", url: "https://registry.example.test" };
const resolvedExtension = {
  owner: "@acme",
  type: "skill",
  name: "code-review",
  resolution: { type: "registry", version: "1.2.3" },
};
const extensionResult = {
  ref: "@acme/skills/code-review",
  source: registrySource,
  resolved: true,
  extension: resolvedExtension,
  attestedBy: ["package", "extension"],
  official: true,
  packageVersionInRange: true,
};

/** Decode as the generated transport does, then refine as the client does. */
const discover = (extensions: ReadonlyArray<unknown>) =>
  Schema.decodeUnknownEffect(DiscoveryPostDiscovery200)({
    results: [{ purl: "pkg:npm/react", version: "18.2.0", status: "resolved", extensions }],
  }).pipe(
    Effect.flatMap(refineDiscoveryResponse),
    Effect.map((response) => response.results[0]?.extensions[0]),
  );

describe("refineDiscoveryResponse", () => {
  it.effect("refines a resolved Registry result into domain identities", () =>
    Effect.gen(function* () {
      const result = yield* discover([extensionResult]);
      expect(result?.source).toEqual({
        type: "registry",
        url: new URL("https://registry.example.test"),
      });
      expect(result?.extension?.resolution).toEqual({ type: "registry", version: "1.2.3" });
      expect(result?.official).toBe(true);
      expect(result?.attestedBy).toEqual(["package", "extension"]);
    }),
  );

  it.effect("leaves an unresolved result without an extension when it is null", () =>
    Effect.gen(function* () {
      const { extension: _resolved, ...unresolved } = extensionResult;
      const result = yield* discover([
        { ...unresolved, extension: null, resolved: false, official: false },
      ]);
      expect(result?.extension).toBeUndefined();
      expect(result?.resolved).toBe(false);
    }),
  );

  it.effect.each([
    {
      label: "official status for a non-Registry source",
      entry: {
        ...extensionResult,
        source: { type: "path", path: "extensions/code-review" },
        extension: {
          ...resolvedExtension,
          resolution: { type: "path", path: "extensions/code-review" },
        },
      },
    },
    {
      label: "a resolution that does not match the source",
      entry: {
        ...extensionResult,
        extension: {
          ...resolvedExtension,
          resolution: { type: "path", path: "extensions/code-review" },
        },
      },
    },
  ])("rejects $label", ({ entry }) =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(discover([entry]));
      expect(failure._tag).toBe("SchemaError");
    }),
  );
});
