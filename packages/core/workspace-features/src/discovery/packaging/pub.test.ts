import { fileURLToPath, pathToFileURL } from "node:url";
import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { pubDetector, pubReader } from "./pub.js";

const pubType = Schema.decodeUnknownSync(PackageTypeSchema)("pub");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write pubspec.yaml, run detector, clean up. */
const detectInTempDir = (pubspecYaml: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "pubspec.yaml"), pubspecYaml);
    return yield* detectIn(pubDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("pubDetector", () => {
  it.effect("extracts from dependencies and dev_dependencies, versioning only exact versions", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const pubspec = [
          "name: my_app",
          "version: 1.0.0",
          "",
          "dependencies:",
          "  http: 1.2.0",
          "  provider: ^6.0.0",
          "",
          "dev_dependencies:",
          "  test: ^1.24.0",
        ].join("\n");
        const result = yield* detectInTempDir(pubspec);
        expect(result).toHaveLength(3);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("http");
        expect(names).toContain("provider");
        expect(names).toContain("test");
        expect(result.find((r) => r.purl.name === "http")?.purl).toEqual(
          makePurl({ type: "pub", name: "http", version: "1.2.0" }),
        );
        expect(result.find((r) => r.purl.name === "provider")?.purl.version).toBeUndefined();
      }),
    ),
  );
});

/**
 * Resolve a package_config.json `rootUri` the same way the reader does, so
 * fixtures with `file://` URIs land where the reader will look for them.
 */
const resolveRootUri = (dartToolDir: string, rootUri: string): string =>
  fileURLToPath(new URL(rootUri, new URL(`${pathToFileURL(dartToolDir).href}/`)));

/**
 * Helper to set up a temp project with .dart_tool/package_config.json for
 * reader tests. `packageConfig` is a function of the temp dir so fixtures can
 * embed absolute `file://` URIs built from the dynamic temp path.
 */
const readInTempDir = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  packageConfig: (tmpDir: string) => string,
  targetPubspec: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    // Write the root pubspec.yaml (source for the detected package)
    yield* fs.writeFileString(path.join(tmpDir, "pubspec.yaml"), "name: my_app");

    const resolvedConfig = packageConfig(tmpDir);
    const dartToolDir = path.join(tmpDir, ".dart_tool");
    yield* fs.makeDirectory(dartToolDir, { recursive: true });
    yield* fs.writeFileString(path.join(dartToolDir, "package_config.json"), resolvedConfig);

    // Parse the package config to find the rootUri and write the pubspec there
    const config = JSON.parse(resolvedConfig) as {
      packages?: Array<{ name: string; rootUri: string }>;
    };
    const pkgEntry = config.packages?.find((p) => p.name === pkgPurl.name);
    if (pkgEntry !== undefined) {
      const packageRoot = resolveRootUri(path.resolve(dartToolDir), pkgEntry.rootUri);
      yield* fs.makeDirectory(packageRoot, { recursive: true });
      yield* fs.writeFileString(path.join(packageRoot, "pubspec.yaml"), targetPubspec);
    }

    const detected = {
      purl: pkgPurl,
      type: pubType,
      source: path.join(tmpDir, "pubspec.yaml"),
    };
    return yield* pubReader.read(detected);
  }).pipe(Effect.scoped);

describe("pubReader", () => {
  it.effect("resolves an absolute file:// rootUri written by `dart pub get`", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const path = yield* Path.Path;
        const purl = makePurl({ type: "pub", name: "riverpod" });
        const packageConfig = (tmpDir: string) =>
          JSON.stringify({
            configVersion: 2,
            packages: [
              {
                name: "riverpod",
                rootUri: pathToFileURL(
                  path.join(tmpDir, ".pub-cache", "hosted", "pub.dev", "riverpod-2.0.0"),
                ).href,
              },
            ],
          });
        const targetPubspec = [
          "name: riverpod",
          "version: 2.0.0",
          "",
          "agentExtensions:",
          '  - { ref: "@riverpod/skills/riverpod", versionRange: "^2.0.0" }',
        ].join("\n");

        const result = yield* readInTempDir(purl, packageConfig, targetPubspec);
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            { ref: "@riverpod/skills/riverpod", versionRange: "^2.0.0" },
          ]);
        }
      }),
    ),
  );
});
