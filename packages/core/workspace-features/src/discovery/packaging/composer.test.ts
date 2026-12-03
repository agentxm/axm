import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { composerDetector, composerReader } from "./composer.js";

const composerType = Schema.decodeUnknownSync(PackageTypeSchema)("composer");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write composer.json, run detector, clean up. */
const detectInTempDir = (composerJson: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "composer.json"), composerJson);
    return yield* detectIn(composerDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("composerDetector", () => {
  it.effect("extracts range requirements from require and require-dev as versionless purls", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const result = yield* detectInTempDir(
          JSON.stringify({
            require: { "laravel/framework": "^10.0" },
            "require-dev": { "phpunit/phpunit": "^10.0" },
          }),
        );
        expect(result.map((r) => r.purl)).toEqual([
          makePurl({ type: "composer", namespace: "laravel", name: "framework" }),
          makePurl({ type: "composer", namespace: "phpunit", name: "phpunit" }),
        ]);
      }),
    ),
  );

  it.effect("exact version includes version in purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const result = yield* detectInTempDir(
          JSON.stringify({ require: { "guzzlehttp/guzzle": "7.5.0" } }),
        );
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "composer",
            namespace: "guzzlehttp",
            name: "guzzle",
            version: "7.5.0",
          }),
        );
      }),
    ),
  );
});

describe("composerReader", () => {
  it.effect("extracts extensions from the vendored package's extra.agentExtensions", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(path.join(tmpDir, "composer.json"), "{}");
        const pkgDir = path.join(tmpDir, "vendor", "laravel", "framework");
        yield* fs.makeDirectory(pkgDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(pkgDir, "composer.json"),
          JSON.stringify({
            name: "laravel/framework",
            extra: {
              agentExtensions: [{ ref: "@laravel/skills/framework", versionRange: "^1.0.0" }],
            },
          }),
        );

        const result = yield* composerReader.read({
          purl: makePurl({ type: "composer", namespace: "laravel", name: "framework" }),
          type: composerType,
          source: path.join(tmpDir, "composer.json"),
        });
        expect(result).toEqual(
          Option.some([{ ref: "@laravel/skills/framework", versionRange: "^1.0.0" }]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
