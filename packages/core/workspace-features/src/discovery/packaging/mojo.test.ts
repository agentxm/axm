import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { mojoDetector, mojoReader } from "./mojo.js";

const mojoType = Schema.decodeUnknownSync(PackageTypeSchema)("mojo");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write pixi.toml, run detector, clean up. */
const detectInTempDir = (pixi: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "pixi.toml"), pixi);
    return yield* detectIn(mojoDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("mojoDetector", () => {
  it.effect("extracts mojo and conda dependencies with exact versions only", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const pixi = `[project]
name = "my-mojo-project"

[dependencies]
max = "24.6.0"
numpy = ">=1.26"
`;
        const result = yield* detectInTempDir(pixi);
        expect(result).toHaveLength(2);

        // max is mojo-specific (pkg:mojo) and keeps its exact version
        const maxDep = result.find((r) => r.purl.name === "max");
        expect(maxDep?.purl).toEqual(makePurl({ type: "mojo", name: "max", version: "24.6.0" }));

        // numpy is conda (pkg:conda); its range stays versionless
        const numpyDep = result.find((r) => r.purl.name === "numpy");
        expect(numpyDep?.purl).toEqual(makePurl({ type: "conda", name: "numpy" }));
      }),
    ),
  );
});

/** Helper to set up a temp pixi environment cache for reader tests. */
const readInTempPixiCache = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  agentExtensionsJsonContent: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    // Set up pixi environment cache structure
    const condaMetaDir = path.join(
      tmpDir,
      ".pixi",
      "envs",
      "default",
      "conda-meta",
      `${pkgPurl.name}-${pkgPurl.version ?? "24.6.0"}`,
    );
    yield* fs.makeDirectory(condaMetaDir, { recursive: true });
    yield* fs.writeFileString(
      path.join(condaMetaDir, "agent-extensions.json"),
      agentExtensionsJsonContent,
    );

    // Write a source manifest in the project dir
    yield* fs.writeFileString(
      path.join(tmpDir, "pixi.toml"),
      `[dependencies]\n${pkgPurl.name} = ">=1.0"`,
    );

    const detected = {
      purl: pkgPurl,
      type: mojoType,
      source: path.join(tmpDir, "pixi.toml"),
    };

    return yield* mojoReader.read(detected);
  }).pipe(Effect.scoped);

describe("mojoReader", () => {
  it.effect("extracts extensions from agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({
          type: "mojo",
          name: "max",
          version: "24.6.0",
        });
        const result = yield* readInTempPixiCache(
          purl,
          JSON.stringify({
            agentExtensions: [{ ref: "@modular/skills/max", versionRange: "^1.0.0" }],
          }),
        );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@modular/skills/max", versionRange: "^1.0.0" }]);
        }
      }),
    ),
  );
});
