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
import { gemDetector, gemReader } from "./gem.js";

const gemType = Schema.decodeUnknownSync(PackageTypeSchema)("gem");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write Gemfile and/or gemspec, run detector, clean up. */
const detectInTempDir = (opts: {
  readonly gemfile?: string;
  readonly gemspecs?: ReadonlyArray<{ readonly name: string; readonly content: string }>;
}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    if (opts.gemfile !== undefined) {
      yield* fs.writeFileString(path.join(tmpDir, "Gemfile"), opts.gemfile);
    }
    if (opts.gemspecs !== undefined) {
      for (const spec of opts.gemspecs) {
        yield* fs.writeFileString(path.join(tmpDir, spec.name), spec.content);
      }
    }
    return yield* detectIn(gemDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("gemDetector", () => {
  it.effect("exact version pin includes version in purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const gemfile = "gem 'puma', '5.6.7'";
        const result = yield* detectInTempDir({ gemfile });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(makePurl({ type: "gem", name: "puma", version: "5.6.7" }));
      }),
    ),
  );

  it.effect("add_dependency extracted", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const gemspec = [
          "Gem::Specification.new do |spec|",
          '  spec.add_dependency "nokogiri", "~> 1.15"',
          "end",
        ].join("\n");
        const result = yield* detectInTempDir({
          gemspecs: [{ name: "test.gemspec", content: gemspec }],
        });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl.name).toBe("nokogiri");
      }),
    ),
  );

  it.effect("path dependency is skipped", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const gemfile = "gem 'my-lib', path: '../my-lib'";
        const result = yield* detectInTempDir({ gemfile });
        expect(result).toEqual([]);
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// gem Reader tests
// ──────────────────────────────────────────────────────────────────

describe("gemReader", () => {
  it.effect("extracts extensions from agentExtensions metadata", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();
        const gemDir = path.join(tmpDir, "gems");
        const specsDir = path.join(gemDir, "specifications");
        yield* fs.makeDirectory(specsDir, { recursive: true });
        yield* fs.writeFileString(
          path.join(specsDir, "rails-7.1.0.gemspec"),
          [
            "Gem::Specification.new do |s|",
            '  s.name = "rails"',
            '  s.version = "7.1.0"',
            "  s.metadata = {",
            '    "agent_extensions" => "[{\\"ref\\":\\"@rails/skills/rails\\",\\"versionRange\\":\\"^1.0.0\\"}]"',
            "  }",
            "end",
          ].join("\n"),
        );

        const result = yield* gemReader
          .read({
            purl: makePurl({ type: "gem", name: "rails", version: "7.1.0" }),
            type: gemType,
            source: path.join(tmpDir, "Gemfile"),
          })
          .pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnv({ env: { GEM_HOME: gemDir } })),
            ),
          );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@rails/skills/rails", versionRange: "^1.0.0" }]);
        }
      }).pipe(Effect.scoped),
    ),
  );
});
