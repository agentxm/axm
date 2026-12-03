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
import { condaDetector, condaReader } from "./conda.js";

const condaType = Schema.decodeUnknownSync(PackageTypeSchema)("conda");
const pypiType = Schema.decodeUnknownSync(PackageTypeSchema)("pypi");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(condaDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("condaDetector", () => {
  it.effect("environment.yml pin with build string keeps only the version", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const envYml = ["dependencies:", "  - numpy=1.24.0=py311h54d7cd4_0"].join("\n");
        const result = yield* detectInTempDir({ "environment.yml": envYml });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "conda", name: "numpy", version: "1.24.0" }),
        );
      }),
    ),
  );

  it.effect("environment.yml version range is versionless", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const envYml = ["dependencies:", "  - numpy >=1.24"].join("\n");
        const result = yield* detectInTempDir({ "environment.yml": envYml });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(makePurl({ type: "conda", name: "numpy" }));
      }),
    ),
  );

  it.effect("pip dependencies produce pypi purls", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const envYml = ["dependencies:", "  - numpy", "  - pip:", "    - requests==2.31.0"].join(
          "\n",
        );
        const result = yield* detectInTempDir({ "environment.yml": envYml });
        expect(result).toHaveLength(2);

        const condaDeps = result.filter((r) => r.type === condaType);
        const pypiDeps = result.filter((r) => r.type === pypiType);

        expect(condaDeps).toHaveLength(1);
        expect(condaDeps[0]?.purl.name).toBe("numpy");

        expect(pypiDeps).toHaveLength(1);
        expect(pypiDeps[0]?.purl).toEqual(
          makePurl({ type: "pypi", name: "requests", version: "2.31.0" }),
        );
      }),
    ),
  );

  it.effect("extracts meta.yaml requirements host and run", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const metaYaml = [
          "package:",
          "  name: mypackage",
          "  version: 1.0.0",
          "",
          "requirements:",
          "  host:",
          "    - python",
          "    - numpy",
          "  run:",
          "    - python",
          "    - pandas",
        ].join("\n");
        const result = yield* detectInTempDir({ "meta.yaml": metaYaml });
        expect(result).toHaveLength(4);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("python");
        expect(names).toContain("numpy");
        expect(names).toContain("pandas");
      }),
    ),
  );
});

/** Helper to set up a temp CONDA_PREFIX for reader tests. */
const readInTempCondaPrefix = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  options: {
    readonly agentExtensionsJsonContent?: string;
    readonly aboutJsonContent?: string;
    readonly aboutJsonPkgDirPrefix?: string;
  },
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const condaPrefix = path.join(tmpDir, "conda-env");

    if (options.agentExtensionsJsonContent !== undefined) {
      const agentExtensionsDir = path.join(condaPrefix, "share", "agent-extensions", pkgPurl.name);
      yield* fs.makeDirectory(agentExtensionsDir, { recursive: true });
      yield* fs.writeFileString(
        path.join(agentExtensionsDir, "agent-extensions.json"),
        options.agentExtensionsJsonContent,
      );
    }

    if (options.aboutJsonContent !== undefined) {
      const pkgDirName = options.aboutJsonPkgDirPrefix ?? `${pkgPurl.name}-1.0.0-py311_0`;
      const infoDir = path.join(condaPrefix, "pkgs", pkgDirName, "info");
      yield* fs.makeDirectory(infoDir, { recursive: true });
      yield* fs.writeFileString(path.join(infoDir, "about.json"), options.aboutJsonContent);
    }

    const detected = {
      purl: pkgPurl,
      type: condaType,
      source: path.join(tmpDir, "project", "environment.yml"),
    };

    return yield* condaReader
      .read(detected)
      .pipe(
        Effect.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { CONDA_PREFIX: condaPrefix } })),
        ),
      );
  }).pipe(Effect.scoped);

describe("condaReader", () => {
  it.effect("extracts extensions from share/agent-extensions", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "conda", name: "numpy" });
        const result = yield* readInTempCondaPrefix(purl, {
          agentExtensionsJsonContent: JSON.stringify({
            agentExtensions: [{ ref: "@numpy/skills/numpy", versionRange: "^1.0.0" }],
          }),
        });
        expect(result).toEqual(
          Option.some([{ ref: "@numpy/skills/numpy", versionRange: "^1.0.0" }]),
        );
      }),
    ),
  );

  it.effect("falls back to package cache about.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "conda", name: "scikit-learn" });
        const result = yield* readInTempCondaPrefix(purl, {
          aboutJsonContent: JSON.stringify({
            extra: {
              agentExtensions: [{ ref: "@sklearn/skills/sklearn", versionRange: "^1.0.0" }],
            },
          }),
          aboutJsonPkgDirPrefix: "scikit-learn-1.0.0-py311_0",
        });
        expect(result).toEqual(
          Option.some([{ ref: "@sklearn/skills/sklearn", versionRange: "^1.0.0" }]),
        );
      }),
    ),
  );
});
