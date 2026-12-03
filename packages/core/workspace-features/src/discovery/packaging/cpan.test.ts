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
import { cpanDetector, cpanReader } from "./cpan.js";

const cpanType = Schema.decodeUnknownSync(PackageTypeSchema)("cpan");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write cpan files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(cpanDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("cpanDetector", () => {
  it.effect("extracts cpanfile requires as distribution purls", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const content = [
          "requires 'Moose', '2.2014';",
          "requires 'DBI';",
          "requires 'JSON::XS', '3.04';",
        ].join("\n");
        const result = yield* detectInTempDir({ cpanfile: content });
        expect(result.map((r) => r.purl)).toEqual([
          makePurl({ type: "cpan", name: "Moose", version: "2.2014" }),
          makePurl({ type: "cpan", name: "DBI" }),
          makePurl({ type: "cpan", name: "JSON-XS", version: "3.04" }),
        ]);
      }),
    ),
  );

  it.effect("extracts dependencies from Makefile.PL PREREQ_PM", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const content = [
          "use ExtUtils::MakeMaker;",
          "WriteMakefile(",
          "    NAME => 'My::Module',",
          "    PREREQ_PM => {",
          "        'Moose' => '2.2014',",
          "        'DBI' => '0',",
          "    },",
          ");",
        ].join("\n");
        const result = yield* detectInTempDir({ "Makefile.PL": content });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("Moose");
        expect(names).toContain("DBI");
      }),
    ),
  );
});

describe("cpanReader", () => {
  it.effect("extracts extensions from x_agent_extensions in MYMETA.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const libPath = path.join(tmpDir, "perl5");
        const metaDirPath = path.join(libPath, ".meta", "Moose-2.2014");
        yield* fs.makeDirectory(metaDirPath, { recursive: true });
        yield* fs.writeFileString(
          path.join(metaDirPath, "MYMETA.json"),
          JSON.stringify({
            name: "Moose",
            version: "2.2014",
            x_agent_extensions: [{ ref: "@perl/skills/moose", versionRange: "^1.0.0" }],
          }),
        );

        const result = yield* cpanReader
          .read({
            purl: makePurl({ type: "cpan", name: "Moose", version: "2.2014" }),
            type: cpanType,
            source: path.join(tmpDir, "project", "cpanfile"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnv({ env: { PERL5LIB: libPath } })),
            ),
          );
        expect(result).toEqual(
          Option.some([{ ref: "@perl/skills/moose", versionRange: "^1.0.0" }]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
