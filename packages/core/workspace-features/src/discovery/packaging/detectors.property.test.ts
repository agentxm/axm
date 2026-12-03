import { detectIn, withPackagingContext } from "./test-support/context.js";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { describe } from "@effect/vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import * as Effect from "effect/Effect";

import { packageDetectors } from "./index.js";

const manifestNames = [
  "package.json",
  "go.mod",
  "pyproject.toml",
  "requirements.txt",
  "Cargo.toml",
  "Gemfile",
  "sample.gemspec",
  "pom.xml",
  "build.gradle",
  "sample.csproj",
  "composer.json",
  "Package.swift",
  "mix.exs",
  "pubspec.yaml",
  "Dockerfile",
  "Podfile",
  "environment.yml",
  "meta.yaml",
  "conanfile.txt",
  "DESCRIPTION",
  "cpanfile",
  "sample.cabal",
  "Project.toml",
  "sample.rockspec",
  "sample.opam",
  "dune-project",
  "MODULE.bazel",
  "build.zig.zon",
  "deno.json",
  "jsr.json",
  "pixi.toml",
] as const;

describe("package detectors", () => {
  fastCheckIt.prop(
    { content: FastCheck.string({ maxLength: 300 }) },
    { numRuns: 50, seed: 0x41584d },
  )("never defect on arbitrary manifest content", ({ content }) =>
    // eslint-disable-next-line no-restricted-syntax -- The fast-check Vitest adapter requires a Promise-returning property callback.
    Effect.runPromise(
      withPackagingContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const dir = yield* fs.makeTempDirectoryScoped({ prefix: "package-detectors-property-" });
          for (const manifest of manifestNames) {
            yield* fs.writeFileString(path.join(dir, manifest), content);
          }
          yield* Effect.forEach(packageDetectors, (detector) => detectIn(detector, dir), {
            concurrency: 8,
            discard: true,
          });
        }).pipe(Effect.scoped),
      ),
    ),
  );
});
