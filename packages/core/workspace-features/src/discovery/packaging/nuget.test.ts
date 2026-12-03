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
import { nugetDetector, nugetReader } from "./nuget.js";

const nugetType = Schema.decodeUnknownSync(PackageTypeSchema)("nuget");
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir with specified files, run detector, clean up. */
const detectInTempDir = (
  files: ReadonlyArray<{ readonly name: string; readonly content: string }>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    for (const file of files) {
      const filePath = path.join(tmpDir, file.name);
      const dir = path.dirname(filePath);
      yield* fs.makeDirectory(dir, { recursive: true });
      yield* fs.writeFileString(filePath, file.content);
    }
    return yield* detectIn(nugetDetector, tmpDir);
  }).pipe(Effect.scoped);

describe("nugetDetector", () => {
  it.effect("extracts PackageReference from csproj", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const csproj = `<Project Sdk="Microsoft.NET.Sdk">
  <ItemGroup>
    <PackageReference Include="Newtonsoft.Json" Version="13.0.3" />
  </ItemGroup>
</Project>`;
        const result = yield* detectInTempDir([{ name: "MyApp.csproj", content: csproj }]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "nuget", name: "newtonsoft.json", version: "13.0.3" }),
        );
      }),
    ),
  );

  it.effect("extracts PackageVersion from Directory.Packages.props", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const props = `<Project>
  <ItemGroup>
    <PackageVersion Include="Newtonsoft.Json" Version="13.0.3" />
  </ItemGroup>
</Project>`;
        const result = yield* detectInTempDir([
          { name: "Directory.Packages.props", content: props },
        ]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "nuget", name: "newtonsoft.json", version: "13.0.3" }),
        );
      }),
    ),
  );

  it.effect("extracts package from packages.config", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const config = `<?xml version="1.0" encoding="utf-8"?>
<packages>
  <package id="Newtonsoft.Json" version="13.0.3" targetFramework="net48" />
</packages>`;
        const result = yield* detectInTempDir([{ name: "packages.config", content: config }]);
        expect(result).toHaveLength(1);
        expect(result[0]?.purl).toEqual(
          makePurl({ type: "nuget", name: "newtonsoft.json", version: "13.0.3" }),
        );
      }),
    ),
  );
});

/** Helper to set up a temp NuGet packages folder for reader tests. */
const readInTempNuget = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  agentExtensionsJsonContent: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const packagesFolder = path.join(tmpDir, "nuget-packages");

    const pkgId = pkgPurl.name.toLowerCase();
    const version = pkgPurl.version ?? "0.0.0";
    const pkgDir = path.join(packagesFolder, pkgId, version);
    yield* fs.makeDirectory(pkgDir, { recursive: true });
    yield* fs.writeFileString(
      path.join(pkgDir, "agent-extensions.json"),
      agentExtensionsJsonContent,
    );

    const detected = {
      purl: pkgPurl,
      type: nugetType,
      source: "/tmp/fake/MyApp.csproj",
    };

    // Override NUGET_PACKAGES for this test
    return yield* nugetReader
      .read(detected)
      .pipe(
        Effect.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { NUGET_PACKAGES: packagesFolder } })),
        ),
      );
  }).pipe(Effect.scoped);

describe("nugetReader", () => {
  it.effect("extracts extensions from agent-extensions.json", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({
          type: "nuget",
          name: "newtonsoft.json",
          version: "13.0.3",
        });
        const result = yield* readInTempNuget(
          purl,
          JSON.stringify({
            agentExtensions: [{ ref: "@newtonsoft/skills/json", versionRange: "^1.0.0" }],
          }),
        );
        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            { ref: "@newtonsoft/skills/json", versionRange: "^1.0.0" },
          ]);
        }
      }),
    ),
  );
});
