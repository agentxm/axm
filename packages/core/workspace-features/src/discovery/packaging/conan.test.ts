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
import { conanDetector, conanReader } from "./conan.js";

const conanType = Schema.decodeUnknownSync(PackageTypeSchema)("conan");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write conan files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(conanDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("conanDetector", () => {
  it.effect("extracts dependencies from the conanfile.txt [requires] section", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const content = [
          "[requires]",
          "zlib/1.2.13",
          "openssl/3.1.0",
          "",
          "[generators]",
          "CMakeDeps",
        ].join("\n");
        const result = yield* detectInTempDir({ "conanfile.txt": content });
        expect(result).toHaveLength(2);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "conan", name: "zlib", version: "1.2.13" }),
        );
        expect(result[1]?.purl).toEqual(
          makePurl({ type: "conan", name: "openssl", version: "3.1.0" }),
        );
      }),
    ),
  );

  it.effect("extracts from conanfile.py self.requires()", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const content = [
          "from conan import ConanFile",
          "",
          "class MyConan(ConanFile):",
          "    def requirements(self):",
          '        self.requires("zlib/1.2.13")',
          '        self.requires("boost/1.82.0")',
        ].join("\n");
        const result = yield* detectInTempDir({ "conanfile.py": content });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("zlib");
        expect(names).toContain("boost");
      }),
    ),
  );
});

describe("conanReader", () => {
  it.effect("extracts extensions from the cached conandata.yml", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const conanCache = path.join(tmpDir, "conan-cache");
        const exportDir = path.join(conanCache, "p", "zlib", "1.2.13", "export");
        yield* fs.makeDirectory(exportDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(exportDir, "conandata.yml"),
          ["agentExtensions:", '  - { ref: "@conan/skills/zlib", versionRange: "^1.0.0" }'].join(
            "\n",
          ),
        );

        const result = yield* conanReader
          .read({
            purl: makePurl({ type: "conan", name: "zlib", version: "1.2.13" }),
            type: conanType,
            source: path.join(tmpDir, "project", "conanfile.txt"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({ env: { CONAN_USER_HOME: conanCache } }),
              ),
            ),
          );
        expect(result).toEqual(
          Option.some([{ ref: "@conan/skills/zlib", versionRange: "^1.0.0" }]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
