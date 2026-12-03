import { detectIn, withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { hexDetector, hexReader } from "./hex.js";

const hexType = Schema.decodeUnknownSync(PackageTypeSchema)("hex");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write mix.exs and/or gleam.toml, run detector, clean up. */
const detectInTempDir = (files: { readonly mixExs?: string; readonly gleamToml?: string }) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    if (files.mixExs !== undefined) {
      yield* fs.writeFileString(path.join(tmpDir, "mix.exs"), files.mixExs);
    }
    if (files.gleamToml !== undefined) {
      yield* fs.writeFileString(path.join(tmpDir, "gleam.toml"), files.gleamToml);
    }
    return yield* detectIn(hexDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("hexDetector", () => {
  it.effect("exact version in mix.exs", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const mixExs = `
defp deps do
  [{:jason, "1.4.1"}]
end`;
        const result = yield* detectInTempDir({ mixExs });
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(makePurl({ type: "hex", name: "jason", version: "1.4.1" }));
      }),
    ),
  );

  it.effect("path dependency skipped", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const mixExs = `
defp deps do
  [{:my_lib, path: "../my_lib"}]
end`;
        const result = yield* detectInTempDir({ mixExs });
        expect(result).toEqual([]);
      }),
    ),
  );

  it.effect("extracts from [dependencies] section", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const gleamToml = `
name = "my_project"
version = "1.0.0"

[dependencies]
gleam_stdlib = ">= 0.34.0 and < 2.0.0"
gleam_json = "1.0.0"
`;
        const result = yield* detectInTempDir({ gleamToml });
        expect(result).toHaveLength(2);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("gleam_stdlib");
        expect(names).toContain("gleam_json");
      }),
    ),
  );
});

// ──────────────────────────────────────────────────────────────────
// hex Reader tests
// ──────────────────────────────────────────────────────────────────

/** Helper to set up a temp project with deps dir for reader tests. */
const readInTempDir = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  opts: {
    readonly agentExtensionsJson?: string;
    readonly hexMetadataConfig?: string;
  },
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    // Write the root mix.exs (source for the detected package)
    yield* fs.writeFileString(path.join(tmpDir, "mix.exs"), "# mix.exs");

    const pkgName = pkgPurl.name;
    const pkgDir = path.join(tmpDir, "deps", pkgName);

    if (opts.agentExtensionsJson !== undefined || opts.hexMetadataConfig !== undefined) {
      yield* fs.makeDirectory(pkgDir, { recursive: true });
    }

    if (opts.agentExtensionsJson !== undefined) {
      yield* fs.writeFileString(
        path.join(pkgDir, "agent-extensions.json"),
        opts.agentExtensionsJson,
      );
    }

    if (opts.hexMetadataConfig !== undefined) {
      yield* fs.writeFileString(path.join(pkgDir, "hex_metadata.config"), opts.hexMetadataConfig);
    }

    const detected = {
      purl: pkgPurl,
      type: hexType,
      source: path.join(tmpDir, "mix.exs"),
    };
    return yield* hexReader.read(detected);
  }).pipe(Effect.scoped);

describe("hexReader", () => {
  it.effect("extracts extensions from agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "hex", name: "phoenix" });
        const result = yield* readInTempDir(purl, {
          agentExtensionsJson: JSON.stringify({
            agentExtensions: [{ ref: "@phoenixframework/skills/phoenix", versionRange: "^1.0.0" }],
          }),
        });
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            { ref: "@phoenixframework/skills/phoenix", versionRange: "^1.0.0" },
          ]);
        }
      }),
    ),
  );

  it.effect("reads from hex_metadata.config extra field when no agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "hex", name: "jason" });
        const hexMeta = `{<<"name">>,<<"jason">>}.\n{<<"extra">>, [{<<"agentExtensions">>, <<"[{\\"ref\\":\\"@hex/skills/jason\\",\\"versionRange\\":\\"^1.0.0\\"}]">>}]}.`;
        const result = yield* readInTempDir(purl, { hexMetadataConfig: hexMeta });
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([{ ref: "@hex/skills/jason", versionRange: "^1.0.0" }]);
        }
      }),
    ),
  );
});
