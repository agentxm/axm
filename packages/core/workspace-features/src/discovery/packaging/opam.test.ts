import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { opamDetector, opamReader } from "./opam.js";

const opamType = Schema.decodeUnknownSync(PackageTypeSchema)("opam");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write opam/dune files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(opamDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("opamDetector", () => {
  it.effect("extracts opam depends, versioning only exact constraints", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const opamContent = [
          'opam-version: "2.0"',
          'name: "mylib"',
          "depends: [",
          '  "lwt" {= "5.7.0"}',
          '  "cohttp"',
          '  "yojson"',
          "]",
        ].join("\n");
        const result = yield* detectInTempDir({ "mylib.opam": opamContent });
        expect(result).toHaveLength(3);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("lwt");
        expect(names).toContain("cohttp");
        expect(names).toContain("yojson");
        expect(result.find((r) => r.purl.name === "lwt")?.purl).toEqual(
          makePurl({ type: "opam", name: "lwt", version: "5.7.0" }),
        );
      }),
    ),
  );

  it.effect("extracts from dune-project depends s-expression", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const duneContent = [
          "(lang dune 3.0)",
          "(depends",
          "  (ocaml (>= 5.0))",
          "  (lwt (>= 5.0))",
          "  yojson)",
        ].join("\n");
        const result = yield* detectInTempDir({ "dune-project": duneContent });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("lwt");
        expect(names).toContain("yojson");
        // ocaml should be skipped
        expect(names).not.toContain("ocaml");
      }),
    ),
  );
});

/** Helper to set up a temp opam switch for reader tests. */
const readInTempOpam = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  opamFileContent: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const pkgName = pkgPurl.name;

    const switchDir = path.join(tmpDir, ".opam", "default", "lib", pkgName);
    yield* fs.makeDirectory(switchDir, { recursive: true });
    yield* fs.writeFileString(path.join(switchDir, "opam"), opamFileContent);

    // Override HOME
    const origHome = process.env["HOME"];
    process.env["HOME"] = tmpDir;

    const detected = {
      purl: pkgPurl,
      type: opamType,
      source: path.join(tmpDir, "project", "mylib.opam"),
    };
    return yield* opamReader.read(detected).pipe(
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
  }).pipe(Effect.scoped);

describe("opamReader", () => {
  it.effect("extracts extensions from x-agentExtensions fields", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "opam", name: "lwt" });
        const opamContent = [
          'opam-version: "2.0"',
          'name: "lwt"',
          'x-agent-extensions: [{"ref":"@ocaml/skills/lwt","versionRange":"^1.0.0"}]',
        ].join("\n");
        const result = yield* readInTempOpam(purl, opamContent);
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@ocaml/skills/lwt", versionRange: "^1.0.0" }]);
        }
      }),
    ),
  );
});
