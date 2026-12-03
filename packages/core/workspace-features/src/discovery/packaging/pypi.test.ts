import * as ConfigProvider from "effect/ConfigProvider";
/**
 * Unit tests for pypi detector and reader.
 *
 * @packageDocumentation
 */

import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { pypiDetector, pypiReader } from "./pypi.js";

const pypiType = Schema.decodeUnknownSync(PackageTypeSchema)("pypi");

/** Create a temporary project directory with given files. */
const withProjectDir = <A, E>(
  files: Record<string, string>,
  fn: (dir: string) => Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      const filePath = path.join(tmpDir, name);
      const dir = path.dirname(filePath);
      yield* fs.makeDirectory(dir, { recursive: true });
      yield* fs.writeFileString(filePath, content);
    }
    return yield* fn(tmpDir);
  }).pipe(Effect.scoped);

// ---------------------------------------------------------------------------
// Detector tests
// ---------------------------------------------------------------------------

describe("pypiDetector", () => {
  // --- pyproject.toml ---

  it.effect("parses pyproject.toml [project] and [project.optional-dependencies]", () =>
    withPackagingContext(
      withProjectDir(
        {
          "pyproject.toml": [
            "[project]",
            'dependencies = ["django>=4.0", "requests"]',
            "",
            "[project.optional-dependencies]",
            'dev = ["pytest>=7.0", "black"]',
          ].join("\n"),
        },
        (dir) =>
          Effect.gen(function* () {
            const result = yield* detectIn(pypiDetector, dir);
            const names = result.map((p) => p.purl.name);
            expect(names).toContain("django");
            expect(names).toContain("requests");
            expect(names).toContain("pytest");
            expect(names).toContain("black");
          }),
      ),
    ),
  );

  // --- requirements.txt ---

  it.effect("parses requirements.txt one-per-line", () =>
    withPackagingContext(
      withProjectDir(
        {
          "requirements.txt": "flask>=2.0\nrequests==2.31.0\nnumpy==1.24.*\n",
        },
        (dir) =>
          Effect.gen(function* () {
            const result = yield* detectIn(pypiDetector, dir);
            const flask = result.find((p) => p.purl.name === "flask");
            const requests = result.find((p) => p.purl.name === "requests");
            const numpy = result.find((p) => p.purl.name === "numpy");
            expect(flask).toBeDefined();
            expect(flask?.purl.version).toBeUndefined();
            expect(requests).toBeDefined();
            expect(requests?.purl.version).toBe("2.31.0");
            expect(numpy).toBeDefined();
            expect(numpy?.purl.version).toBeUndefined();
          }),
      ),
    ),
  );

  it.effect("follows -r include directives in requirements.txt", () =>
    withPackagingContext(
      withProjectDir(
        {
          "requirements.txt": "-r requirements-dev.txt\nflask>=2.0\n",
          "requirements-dev.txt": "pytest>=7.0\n",
        },
        (dir) =>
          Effect.gen(function* () {
            const result = yield* detectIn(pypiDetector, dir);
            const names = result.map((p) => p.purl.name);
            expect(names).toContain("flask");
            expect(names).toContain("pytest");
          }),
      ),
    ),
  );

  // --- setup.cfg ---

  it.effect("parses setup.cfg [options] install_requires", () =>
    withPackagingContext(
      withProjectDir(
        {
          "setup.cfg": [
            "[options]",
            "install_requires =",
            "    sqlalchemy>=2.0",
            "    alembic",
          ].join("\n"),
        },
        (dir) =>
          Effect.gen(function* () {
            const result = yield* detectIn(pypiDetector, dir);
            const names = result.map((p) => p.purl.name);
            expect(names).toContain("sqlalchemy");
            expect(names).toContain("alembic");
          }),
      ),
    ),
  );

  // --- Pipfile ---

  it.effect("parses Pipfile [packages]", () =>
    withPackagingContext(
      withProjectDir(
        {
          Pipfile: ["[packages]", 'django = ">=4.0"', 'requests = "*"'].join("\n"),
        },
        (dir) =>
          Effect.gen(function* () {
            const result = yield* detectIn(pypiDetector, dir);
            const names = result.map((p) => p.purl.name);
            expect(names).toContain("django");
            expect(names).toContain("requests");
          }),
      ),
    ),
  );

  // --- Name normalization ---

  it.effect("normalizes underscores to dashes", () =>
    withPackagingContext(
      withProjectDir(
        {
          "requirements.txt": "Flask_RESTful\n",
        },
        (dir) =>
          Effect.gen(function* () {
            const result = yield* detectIn(pypiDetector, dir);
            expect(result[0]?.purl.name).toBe("flask-restful");
          }),
      ),
    ),
  );
});

// ---------------------------------------------------------------------------
// Reader tests
// ---------------------------------------------------------------------------

describe("pypiReader", () => {
  it.effect("locates dist-info with normalized name matching", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tmpDir = yield* fs.makeTempDirectoryScoped();

        const sitePackages = path.join(tmpDir, "lib", "python3.11", "site-packages");
        // dist-info uses underscores but purl uses dashes
        const distInfo = path.join(sitePackages, "Flask_RESTful-0.3.10.dist-info");
        const pkgData = path.join(sitePackages, "flask_restful");

        yield* fs.makeDirectory(distInfo, { recursive: true });
        yield* fs.makeDirectory(pkgData, { recursive: true });

        yield* fs.writeFileString(
          path.join(distInfo, "entry_points.txt"),
          "[agentExtensions]\nmetadata = flask_restful:agent-extensions.json\n",
        );

        yield* fs.writeFileString(
          path.join(pkgData, "agent-extensions.json"),
          JSON.stringify({
            agentExtensions: [{ ref: "@acme/skills/flask-rest", versionRange: "^1.0.0" }],
          }),
        );

        yield* fs.writeFileString(
          path.join(distInfo, "RECORD"),
          "flask_restful/agent-extensions.json,sha256=abc,123\n",
        );

        const pkg = {
          purl: {
            type: pypiType,
            name: "flask-restful",
          },
          type: pypiType,
          source: "requirements.txt",
        };

        const result = yield* pypiReader
          .read(pkg)
          .pipe(
            Effect.provide(
              ConfigProvider.layer(ConfigProvider.fromEnv({ env: { VIRTUAL_ENV: tmpDir } })),
            ),
          );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            { ref: "@acme/skills/flask-rest", versionRange: "^1.0.0" },
          ]);
        }
      }).pipe(Effect.scoped),
    ),
  );
});
