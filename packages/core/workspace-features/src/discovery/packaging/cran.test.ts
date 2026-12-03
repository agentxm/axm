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
import { cranDetector, cranReader } from "./cran.js";

const cranType = Schema.decodeUnknownSync(PackageTypeSchema)("cran");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write DESCRIPTION file, run detector, clean up. */
const detectInTempDir = (description: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "DESCRIPTION"), description);
    return yield* detectIn(cranDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("cranDetector", () => {
  it.effect("collects from Depends, Imports, and Suggests without R itself", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const desc = [
          "Package: mypackage",
          "Version: 1.0.0",
          "Depends: R (>= 4.0), dplyr",
          "Imports: tidyr",
          "Suggests: testthat",
        ].join("\n");
        const result = yield* detectInTempDir(desc);
        expect(result).toHaveLength(3);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("dplyr");
        expect(names).toContain("tidyr");
        expect(names).toContain("testthat");
      }),
    ),
  );

  it.effect("handles continuation lines in DESCRIPTION", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const desc = [
          "Package: mypackage",
          "Version: 1.0.0",
          "Imports: dplyr,",
          "    tidyr,",
          "    ggplot2",
        ].join("\n");
        const result = yield* detectInTempDir(desc);
        expect(result).toHaveLength(3);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("dplyr");
        expect(names).toContain("tidyr");
        expect(names).toContain("ggplot2");
      }),
    ),
  );

  it.effect("packages with version constraints produce versionless purls", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const desc = ["Package: mypackage", "Imports: dplyr (>= 1.0.0)"].join("\n");
        const result = yield* detectInTempDir(desc);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(makePurl({ type: "cran", name: "dplyr" }));
      }),
    ),
  );
});

describe("cranReader", () => {
  it.effect("extracts extensions from the installed package's Config/agentExtensions", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const libPath = path.join(tmpDir, "R-lib");
        const pkgDir = path.join(libPath, "dplyr");
        yield* fs.makeDirectory(pkgDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(pkgDir, "DESCRIPTION"),
          [
            "Package: dplyr",
            "Version: 1.1.4",
            'Config/agentExtensions: [{"ref":"@tidyverse/skills/dplyr","versionRange":"^1.0.0"}]',
          ].join("\n"),
        );

        const result = yield* cranReader
          .read({
            purl: makePurl({ type: "cran", name: "dplyr" }),
            type: cranType,
            source: path.join(tmpDir, "project", "DESCRIPTION"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnv({ env: { R_LIBS_USER: libPath } })),
            ),
          );
        expect(result).toEqual(
          Option.some([{ ref: "@tidyverse/skills/dplyr", versionRange: "^1.0.0" }]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
