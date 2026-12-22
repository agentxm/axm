import { withPackagingContext } from "./test-support/context.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { npmPackageContent, type PackageObservation } from "@agentxm/workspace-kernel/sources";
import { readAgentExtensions } from "./reader-io.js";

const recommendations = (pkg: PackageObservation) => {
  if (pkg.resolution.state !== "resolved") throw new Error("Expected an installed package");
  return readAgentExtensions(pkg.resolution.metadata, pkg.declaration.name);
};

const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);

/** Create a temp dir, write package.json, run detector, clean up. */
const detectInTempDir = (packageJson: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFileString(path.join(tmpDir, "package.json"), packageJson);
    return yield* npmPackageContent.detect(tmpDir);
  }).pipe(Effect.scoped);

describe("npmPackageContent.detect", () => {
  it.effect("collects from dependencies, devDependencies, and peerDependencies", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const result = yield* detectInTempDir(
          JSON.stringify({
            dependencies: { react: "^18.2.0" },
            devDependencies: { vitest: "^1.0.0" },
            peerDependencies: { "react-dom": "^18.0.0" },
          }),
        );
        expect(result).toHaveLength(3);
        const names = result.map((r) => r.purl.name);
        expect(names).toContain("react");
        expect(names).toContain("vitest");
        expect(names).toContain("react-dom");
      }),
    ),
  );
});

/**
 * Helper to set up a temp project that depends on the package at 1.0.0, with
 * its installed metadata, and read the dependency the detector observes.
 */
const readInTempDir = (
  pkgPurl: Schema.Schema.Type<typeof PackageUrlPartsSchema>,
  nodeModulesPackageJson: string,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const tmpDir = yield* fs.makeTempDirectoryScoped();

    const pkgName = pkgPurl.namespace ? `${pkgPurl.namespace}/${pkgPurl.name}` : pkgPurl.name;
    yield* fs.writeFileString(
      path.join(tmpDir, "package.json"),
      JSON.stringify({ dependencies: { [pkgName]: "1.0.0" } }),
    );

    const pkgDir = path.join(tmpDir, "node_modules", pkgName);
    yield* fs.makeDirectory(pkgDir, { recursive: true });
    const manifest: unknown = JSON.parse(nodeModulesPackageJson);
    const object = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(manifest);
    yield* fs.writeFileString(
      path.join(pkgDir, "package.json"),
      JSON.stringify({ version: "1.0.0", ...object }),
    );

    const [detected] = yield* npmPackageContent.detect(tmpDir);
    if (detected === undefined) throw new Error("Expected the declared dependency");
    expect(detected.resolution?.state).toBe("resolved");
    return yield* recommendations(detected);
  }).pipe(Effect.scoped);

describe("npm recommendations", () => {
  it.effect("keeps valid siblings when one recommendation is malformed", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const purl = makePurl({ type: "npm", name: "mixed-lib" });
        const result = yield* readInTempDir(
          purl,
          JSON.stringify({
            name: "mixed-lib",
            agentExtensions: [
              { ref: "not-qualified" },
              {
                ref: "@acme/skills/review",
                source: {
                  type: "git",
                  url: "https://github.com/acme/review.git",
                  revision: "v1.0.0",
                },
              },
            ],
          }),
        );

        expect(Option.isSome(result)).toBe(true);
        if (Option.isSome(result)) {
          expect(result.value).toEqual([
            {
              ref: "@acme/skills/review",
              source: {
                type: "git",
                url: new URL("https://github.com/acme/review.git"),
                revision: "v1.0.0",
              },
            },
          ]);
        }
      }),
    ),
  );

  it.effect("reads the recommendations of the metadata dependency resolution observed", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const metadataPath = path.join(root, "node_modules/react/package.json");
        yield* fs.makeDirectory(path.dirname(metadataPath), { recursive: true });
        yield* fs.writeFileString(
          path.join(root, "package.json"),
          JSON.stringify({ dependencies: { react: "^18" } }),
        );
        yield* fs.writeFileString(
          metadataPath,
          JSON.stringify({
            name: "react",
            version: "18.3.1",
            agentExtensions: [{ ref: "@acme/skills/react-review" }],
          }),
        );
        const [observed] = yield* npmPackageContent.detect(root);
        if (observed === undefined) throw new Error("Expected an observed dependency");
        // A rewrite after resolution is not observed within the same discovery.
        yield* fs.writeFileString(
          metadataPath,
          JSON.stringify({
            name: "react",
            version: "19.0.0",
            agentExtensions: [{ ref: "@acme/skills/unrelated" }],
          }),
        );
        const result = yield* recommendations(observed);
        expect(Option.map(result, (refs) => refs.map((entry) => entry.ref))).toEqual(
          Option.some(["@acme/skills/react-review"]),
        );
      }).pipe(Effect.scoped),
    ),
  );
});
