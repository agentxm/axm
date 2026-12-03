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
import { golangDetector, golangReader } from "./golang.js";

const golangType = Schema.decodeUnknownSync(PackageTypeSchema)("golang");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write go.mod, run detector, clean up. */
const detectInTempDir = (goMod: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "go.mod"), goMod);
    return yield* detectIn(golangDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("golangDetector", () => {
  it.effect("excludes dependencies marked as indirect", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const goMod = [
          "module example.com/myproject",
          "",
          "go 1.21",
          "",
          "require (",
          "\tgithub.com/gin-gonic/gin v1.9.1",
          "\tgolang.org/x/text v0.14.0 // indirect",
          ")",
        ].join("\n");
        const result = yield* detectInTempDir(goMod);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl.name).toBe("gin");
      }),
    ),
  );

  it.effect("v2+ major version suffix removed", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const goMod = "module m\nrequire github.com/foo/bar/v2 v2.1.0";
        const result = yield* detectInTempDir(goMod);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({
            type: "golang",
            namespace: "github.com/foo",
            name: "bar",
            version: "v2.1.0",
          }),
        );
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// golang Reader tests
// ──────────────────────────────────────────────────────────────────

describe("golangReader", () => {
  it.effect("extracts extensions from agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const gopath = path.join(tmpDir, "gopath");
        const modDir = path.join(gopath, "pkg", "mod", "github.com/gorilla/mux@v1.8.1");
        yield* fs.makeDirectory(modDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(modDir, "agent-extensions.json"),
          JSON.stringify({
            agentExtensions: [{ ref: "@gorilla/skills/mux", versionRange: "^1.0.0" }],
          }),
        );

        const result = yield* golangReader
          .read({
            purl: makePurl({
              type: "golang",
              namespace: "github.com/gorilla",
              name: "mux",
              version: "v1.8.1",
            }),
            type: golangType,
            source: path.join(tmpDir, "project", "go.mod"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnv({ env: { GOPATH: gopath } })),
            ),
          );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@gorilla/skills/mux", versionRange: "^1.0.0" }]);
        }
      }).pipe(Effect.scoped),
    ),
  );
});
