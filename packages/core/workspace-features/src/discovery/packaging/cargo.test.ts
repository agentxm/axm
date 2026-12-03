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
import { cargoDetector, cargoReader } from "./cargo.js";

const cargoType = Schema.decodeUnknownSync(PackageTypeSchema)("cargo");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write Cargo.toml, run detector, clean up. */
const detectInTempDir = (cargoToml: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "Cargo.toml"), cargoToml);
    return yield* detectIn(cargoDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("cargoDetector", () => {
  it.effect("collects range dependencies from every section as versionless purls", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const cargoToml = [
          "[package]",
          'name = "my-project"',
          'version = "0.1.0"',
          "",
          "[dependencies]",
          'serde = "1.0"',
          "",
          "[dev-dependencies]",
          'tokio-test = "0.4"',
          "",
          "[build-dependencies]",
          'cc = "1.0"',
        ].join("\n");
        const result = yield* detectInTempDir(cargoToml);
        expect(result.map((r) => r.purl)).toEqual([
          makePurl({ type: "cargo", name: "serde" }),
          makePurl({ type: "cargo", name: "tokio-test" }),
          makePurl({ type: "cargo", name: "cc" }),
        ]);
      }),
    ),
  );

  it.effect("exact version pin includes version in purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const cargoToml = ["[dependencies]", 'serde = "=1.0.193"'].join("\n");
        const result = yield* detectInTempDir(cargoToml);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "cargo", name: "serde", version: "1.0.193" }),
        );
      }),
    ),
  );
});

describe("cargoReader", () => {
  it.effect("extracts extensions from the registry source's cargo-normalized metadata", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const cargoHome = path.join(tmpDir, "cargo-home");
        const crateDir = path.join(
          cargoHome,
          "registry",
          "src",
          "index.crates.io-mock",
          "serde-1.0.193",
        );
        yield* fs.makeDirectory(crateDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(crateDir, "Cargo.toml"),
          [
            "[package]",
            'name = "serde"',
            'version = "1.0.193"',
            "",
            "[[package.metadata.agentExtensions]]",
            'ref = "@serde/skills/serde"',
            'versionRange = "^1.0.0"',
            "",
            "[[package.metadata.agentExtensions]]",
            'ref = "@serde/packs/serde"',
          ].join("\n"),
        );

        const result = yield* cargoReader
          .read({
            purl: makePurl({ type: "cargo", name: "serde", version: "1.0.193" }),
            type: cargoType,
            source: path.join(tmpDir, "project", "Cargo.toml"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnv({ env: { CARGO_HOME: cargoHome } })),
            ),
          );
        expect(result).toEqual(
          Option.some([
            { ref: "@serde/skills/serde", versionRange: "^1.0.0" },
            { ref: "@serde/packs/serde" },
          ]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
