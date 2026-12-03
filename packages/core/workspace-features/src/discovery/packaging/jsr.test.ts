import * as ConfigProvider from "effect/ConfigProvider";
import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { jsrDetector, denoReader } from "./jsr.js";

const jsrType = Schema.decodeUnknownSync(PackageTypeSchema)("jsr");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write deno.json or deno.jsonc, run detector, clean up. */
const detectInTempDir = (denoJson: string, filename = "deno.json") =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, filename), denoJson);
    return yield* detectIn(jsrDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("jsrDetector", () => {
  it.effect("exact version included in purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const denoJson = JSON.stringify({
          imports: {
            "@std/path": "jsr:@std/path@1.0.0",
          },
        });
        const result = yield* detectInTempDir(denoJson);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "jsr",
            namespace: "@std",
            name: "path",
            version: "1.0.0",
          }),
        );
      }),
    ),
  );

  it.effect("parses deno.jsonc with single-line comments", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const denoJsonc = `{
  // This is a comment
  "imports": {
    "@std/fs": "jsr:@std/fs@^1.0.0" // inline comment
  }
}`;
        const result = yield* detectInTempDir(denoJsonc, "deno.jsonc");
        expect(result).toHaveLength(1);
        expect(result[0]?.purl.name).toBe("fs");
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// Deno Reader tests
// ──────────────────────────────────────────────────────────────────

/** Helper to set up a temp Deno cache with agentExtensions metadata for reader tests. */
const readInTempDenoCache = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  denoJsonContent: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    // Set up a fake Deno cache structure
    const namespace = pkgPurl.namespace ?? "";
    const scope = namespace.replaceAll("%40", "@");

    const pkgCacheDir = path.join(
      tmpDir,
      "deno-cache",
      "registries",
      "jsr.io",
      scope,
      pkgPurl.name,
      pkgPurl.version ?? "1.0.0",
    );
    yield* fs.makeDirectory(pkgCacheDir, { recursive: true });
    yield* fs.writeFileString(path.join(pkgCacheDir, "deno.json"), denoJsonContent);

    // Create a source file
    const sourceDir = path.join(tmpDir, "project");
    yield* fs.makeDirectory(sourceDir, { recursive: true });
    yield* fs.writeFileString(path.join(sourceDir, "deno.json"), "{}");

    const detected = {
      purl: pkgPurl,
      type: jsrType,
      source: path.join(sourceDir, "deno.json"),
    };

    // Override DENO_DIR for this test
    return yield* denoReader
      .read(detected)
      .pipe(
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { DENO_DIR: path.join(tmpDir, "deno-cache") } }),
          ),
        ),
      );
  }).pipe(Effect.scoped);

describe("denoReader", () => {
  it.effect("extracts extensions from agentExtensions field", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({
          type: "jsr",
          namespace: "@std",
          name: "fs",
          version: "1.0.0",
        });
        const result = yield* readInTempDenoCache(
          purl,
          JSON.stringify({
            name: "@std/fs",
            agentExtensions: [{ ref: "@deno/skills/fs", versionRange: "^1.0.0" }],
          }),
        );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@deno/skills/fs", versionRange: "^1.0.0" }]);
        }
      }),
    ),
  );
});
