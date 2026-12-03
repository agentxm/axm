import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { luarocksDetector, luarocksReader } from "./luarocks.js";

const luarocksType = Schema.decodeUnknownSync(PackageTypeSchema)("luarocks");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write rockspec files, run detector, clean up. */
const detectInTempDir = (files: Record<string, string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const [name, content] of Object.entries(files)) {
      yield* fs.writeFileString(path.join(tmpDir, name), content);
    }
    return yield* detectIn(luarocksDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("luarocksDetector", () => {
  it.effect("extracts dependencies from rockspec", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const rockspec = [
          'package = "mylib"',
          'version = "1.0-1"',
          "dependencies = {",
          '  "luasocket >= 3.0",',
          '  "luafilesystem"',
          "}",
        ].join("\n");
        const result = yield* detectInTempDir({ "mylib-1.0-1.rockspec": rockspec });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("luasocket");
        expect(names).toContain("luafilesystem");
      }),
    ),
  );

  it.effect("== produces versioned purl", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const rockspec = [
          'package = "mylib"',
          "dependencies = {",
          '  "luasocket == 3.1.0-1"',
          "}",
        ].join("\n");
        const result = yield* detectInTempDir({ "mylib-1.0-1.rockspec": rockspec });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "luarocks", name: "luasocket", version: "3.1.0-1" }),
        );
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// luarocks Reader tests
// ──────────────────────────────────────────────────────────────────

/** Helper to set up a temp LuaRocks tree for reader tests. */
const readInTempLuarocks = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  agentExtensionsJsonContent: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const pkgName = pkgPurl.name;
    const version = pkgPurl.version ?? "0.0.0-0";

    const rockRoot = path.join(
      tmpDir,
      ".luarocks",
      "lib",
      "luarocks",
      "rocks-5.4",
      pkgName,
      version,
    );
    yield* fs.makeDirectory(rockRoot, { recursive: true });
    yield* fs.writeFileString(
      path.join(rockRoot, "agent-extensions.json"),
      agentExtensionsJsonContent,
    );

    const origHome = process.env["HOME"];
    process.env["HOME"] = tmpDir;

    const detected = {
      purl: pkgPurl,
      type: luarocksType,
      source: path.join(tmpDir, "project", "mylib.rockspec"),
    };
    return yield* luarocksReader.read(detected).pipe(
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

describe("luarocksReader", () => {
  it.effect("extracts extensions from agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "luarocks", name: "luasocket", version: "3.1.0" });
        const result = yield* readInTempLuarocks(
          purl,
          JSON.stringify({
            agentExtensions: [{ ref: "@luarocks/skills/luasocket", versionRange: "^1.0.0" }],
          }),
        );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            { ref: "@luarocks/skills/luasocket", versionRange: "^1.0.0" },
          ]);
        }
      }),
    ),
  );
});
