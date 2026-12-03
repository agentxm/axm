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
import { bazelDetector, bazelReader } from "./bazel.js";

const bazelType = Schema.decodeUnknownSync(PackageTypeSchema)("bazel");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

describe("bazelDetector", () => {
  it.effect("extracts versioned purls from bazel_dep directives", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(
          path.join(tmpDir, "MODULE.bazel"),
          [
            'module(name = "myproject")',
            "",
            'bazel_dep(name = "rules_go", version = "0.41.0")',
            'bazel_dep(name = "gazelle", version = "0.33.0")',
          ].join("\n"),
        );
        const result = yield* detectIn(bazelDetector, tmpDir);
        expect(result.map((r) => r.purl)).toEqual([
          makePurl({ type: "bazel", name: "rules_go", version: "0.41.0" }),
          makePurl({ type: "bazel", name: "gazelle", version: "0.33.0" }),
        ]);
      }).pipe(Effect.scoped),
    ),
  );
});

describe("bazelReader", () => {
  it.effect("extracts extensions from the external repository's agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const projectDir = path.join(tmpDir, "project");
        yield* fs.makeDirectory(projectDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(projectDir, "MODULE.bazel"),
          'module(name = "myproject")',
        );
        const outputBase = path.join(tmpDir, "output_base");
        const externalDir = path.join(outputBase, "external", "com_google_protobuf");
        yield* fs.makeDirectory(externalDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(externalDir, "agent-extensions.json"),
          JSON.stringify({
            agentExtensions: [{ ref: "@google/skills/protobuf", versionRange: "^1.0.0" }],
          }),
        );

        const result = yield* bazelReader
          .read({
            purl: makePurl({ type: "bazel", name: "com_google_protobuf" }),
            type: bazelType,
            source: path.join(projectDir, "MODULE.bazel"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({ env: { BAZEL_OUTPUT_BASE: outputBase } }),
              ),
            ),
          );
        expect(result).toEqual(
          Option.some([{ ref: "@google/skills/protobuf", versionRange: "^1.0.0" }]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
