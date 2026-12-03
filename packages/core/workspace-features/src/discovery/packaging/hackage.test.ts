import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { hackageDetector, hackageReader } from "./hackage.js";

const hackageType = Schema.decodeUnknownSync(PackageTypeSchema)("hackage");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write cabal/stack files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(hackageDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("hackageDetector", () => {
  it.effect("extracts dependencies from build-depends", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const cabalContent = [
          "cabal-version: 2.4",
          "name: myproject",
          "version: 0.1.0.0",
          "",
          "library",
          "  build-depends: base >=4.7 && <5, aeson >=2.0, text",
        ].join("\n");
        const result = yield* detectInTempDir({ "myproject.cabal": cabalContent });
        expect(result).toHaveLength(3);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("base");
        expect(names).toContain("aeson");
        expect(names).toContain("text");
      }),
    ),
  );

  it.effect("== pin includes version", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const cabalContent = [
          "name: myproject",
          "library",
          "  build-depends: aeson ==2.1.0.0",
        ].join("\n");
        const result = yield* detectInTempDir({ "myproject.cabal": cabalContent });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "hackage", name: "aeson", version: "2.1.0.0" }),
        );
      }),
    ),
  );

  it.effect("extra-deps version included in purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const stackYaml = ["resolver: lts-21.0", "extra-deps:", "  - aeson-2.1.0.0"].join("\n");
        const result = yield* detectInTempDir({ "stack.yaml": stackYaml });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "hackage", name: "aeson", version: "2.1.0.0" }),
        );
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// hackage Reader tests
// ──────────────────────────────────────────────────────────────────

describe("hackageReader", () => {
  it.effect("extracts extensions from x-agentExtensions fields", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const pkgDir = path.join(tmpDir, ".cabal", "store", "ghc-9.6.3", "aeson-2.2.1.0");
        yield* fs.makeDirectory(pkgDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(pkgDir, "aeson.cabal"),
          [
            "name: aeson",
            "version: 2.2.1.0",
            'x-agent-extensions: [{"ref":"@hackage/skills/aeson","versionRange":"^1.0.0"}]',
          ].join("\n"),
        );

        // The reader resolves the Cabal store from the OS account home.
        const origHome = process.env["HOME"];
        process.env["HOME"] = tmpDir;
        const result = yield* hackageReader
          .read({
            purl: makePurl({ type: "hackage", name: "aeson", version: "2.2.1.0" }),
            type: hackageType,
            source: path.join(tmpDir, "project", "myproject.cabal"),
          })
          .pipe(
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
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@hackage/skills/aeson", versionRange: "^1.0.0" }]);
        }
      }).pipe(Effect.scoped),
    ),
  );
});
