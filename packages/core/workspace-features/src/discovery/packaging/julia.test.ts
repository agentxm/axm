import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { juliaDetector, juliaReader } from "./julia.js";

const juliaType = Schema.decodeUnknownSync(PackageTypeSchema)("julia");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write Project.toml, run detector, clean up. */
const detectInTempDir = (projectToml: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "Project.toml"), projectToml);
    return yield* detectIn(juliaDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("juliaDetector", () => {
  it.effect("compat section ignored for versioning", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const toml = [
          "[deps]",
          'JSON = "682c06a0-de6a-54ab-a142-c8b1cf79cde6"',
          "",
          "[compat]",
          'JSON = "0.21"',
        ].join("\n");
        const result = yield* detectInTempDir(toml);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(makePurl({ type: "julia", name: "JSON" }));
        expect(result[0]?.purl.version).toBeUndefined();
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// julia Reader tests
// ──────────────────────────────────────────────────────────────────

/** Helper to set up a temp Julia packages dir for reader tests. */
const readInTempJulia = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  projectTomlContent: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const pkgName = pkgPurl.name;

    const pkgDir = path.join(tmpDir, ".julia", "packages", pkgName, "abcde");
    yield* fs.makeDirectory(pkgDir, { recursive: true });
    yield* fs.writeFileString(path.join(pkgDir, "Project.toml"), projectTomlContent);

    // Override HOME for this test
    const origHome = process.env["HOME"];
    process.env["HOME"] = tmpDir;

    const detected = {
      purl: pkgPurl,
      type: juliaType,
      source: path.join(tmpDir, "project", "Project.toml"),
    };
    return yield* juliaReader.read(detected).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          if (origHome === undefined) {
            delete process.env["HOME"];
          } else {
            process.env["HOME"] = origHome;
          }
        }),
      ),
    );
  }).pipe(Effect.scoped);

describe("juliaReader", () => {
  it.effect("extracts extensions from agentExtensions", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "julia", name: "DataFrames" });
        const toml = [
          'name = "DataFrames"',
          "",
          'agentExtensions = [{ ref = "@julialang/skills/dataframes", versionRange = "^1.0.0" }]',
        ].join("\n");
        const result = yield* readInTempJulia(purl, toml);
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            { ref: "@julialang/skills/dataframes", versionRange: "^1.0.0" },
          ]);
        }
      }),
    ),
  );
});
