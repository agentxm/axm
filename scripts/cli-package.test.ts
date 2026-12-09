import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { CliPackageError, composeCliManifest } from "./cli-package.js";

const cli = {
  name: "axm.sh",
  private: true,
  version: "1.2.3",
  dependencies: { "@fixture/update": "^0.0.1", effect: "4.0.0-rc.115" },
  exports: { "./app": { types: "./dist/app.d.ts", default: "./dist/app.js" } },
};

describe("compiled CLI package composition", () => {
  it.effect(
    "preserves optional dependencies and promotes a dependency when another owner requires it",
    () =>
      Effect.gen(function* () {
        const result = yield* composeCliManifest(
          { ...cli, optionalDependencies: { native: "1.0.0" } },
          [
            {
              name: "@fixture/update",
              version: "0.0.1",
              private: true,
              dependencies: { native: "1.0.0" },
              optionalDependencies: { optional: "2.0.0" },
            },
          ],
        );
        expect(result.private).toBe(false);
        expect(result.dependencies["@fixture/update"]).toBeUndefined();
        expect(result.dependencies["native"]).toBe("1.0.0");
        expect(result.optionalDependencies).toEqual({ optional: "2.0.0" });
      }),
  );

  it.effect("keeps an exact prerelease when a bundled package declares a compatible range", () =>
    Effect.gen(function* () {
      const preview = "0.31.1-preview.123.abcdef012345";
      const result = yield* composeCliManifest(
        {
          ...cli,
          dependencies: { "@agentxm/extension-content": preview },
        },
        [
          {
            name: "@fixture/update",
            version: "0.0.1",
            private: true,
            dependencies: { "@agentxm/extension-content": `^${preview}` },
          },
        ],
      );
      expect(result.dependencies["@agentxm/extension-content"]).toBe(preview);
    }),
  );

  it.effect("refuses a second version of a shared runtime dependency", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        composeCliManifest(cli, [
          {
            name: "@fixture/update",
            version: "0.0.1",
            private: true,
            dependencies: { effect: "4.0.0-rc.116" },
          },
        ]),
      );
      expect(error).toBeInstanceOf(CliPackageError);
    }),
  );
});
