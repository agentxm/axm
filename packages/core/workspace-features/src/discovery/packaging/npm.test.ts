import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import { npmPackageContent, type PackageObservation } from "@agentxm/workspace-kernel/sources";
import { readAgentExtensions } from "./reader-io.js";
import { withPackagingContext } from "./test-support/context.js";

const recommendations = (pkg: PackageObservation | undefined) => {
  if (pkg?.resolution.state !== "resolved") throw new Error("Expected an installed dependency");
  return readAgentExtensions(pkg.resolution.metadata, pkg.declaration.name);
};

describe("npm recommendations", () => {
  it.effect(
    "keeps declarations from regular, dev and peer dependencies when none are installed",
    () =>
      withPackagingContext(
        Effect.gen(function* () {
          const result = yield* npmPackageContent.detect("/project");
          expect(
            result
              .map(({ purl, declaration, resolution }) => ({
                purl,
                declaration,
                state: resolution.state,
              }))
              .sort((a, b) => a.declaration.name.localeCompare(b.declaration.name, "en")),
          ).toEqual([
            {
              purl: { type: "npm", name: "react" },
              declaration: { name: "react", specifier: "^18.2.0" },
              state: "unavailable",
            },
            {
              purl: { type: "npm", name: "react-dom" },
              declaration: { name: "react-dom", specifier: "^18.0.0" },
              state: "unavailable",
            },
            {
              purl: { type: "npm", name: "vitest" },
              declaration: { name: "vitest", specifier: "^1.0.0" },
              state: "unavailable",
            },
          ]);
        }),
        {
          files: {
            "/project/package.json": JSON.stringify({
              dependencies: { react: "^18.2.0" },
              devDependencies: { vitest: "^1.0.0" },
              peerDependencies: { "react-dom": "^18.0.0" },
            }),
          },
        },
      ),
  );

  it.effect("keeps the Git recommendation beside a malformed recommendation", () =>
    withPackagingContext(
      Effect.gen(function* () {
        const [observed] = yield* npmPackageContent.detect("/project");
        expect(yield* recommendations(observed)).toEqual(
          Option.some([
            {
              ref: "@acme/skills/review",
              source: {
                type: "git",
                url: new URL("https://github.com/acme/review.git"),
                revision: "v1.0.0",
              },
            },
          ]),
        );
      }),
      {
        files: {
          "/project/package.json": JSON.stringify({ dependencies: { "mixed-lib": "1.0.0" } }),
          "/project/node_modules/mixed-lib/package.json": JSON.stringify({
            name: "mixed-lib",
            version: "1.0.0",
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
        },
      },
    ),
  );

  it.effect(
    "a new discovery sees changed metadata while the original observation stays intact",
    () => {
      const metadataPath = "/project/node_modules/react/package.json";
      const installed = (version: string, ref: string) =>
        JSON.stringify({ name: "react", version, agentExtensions: [{ ref }] });
      return withPackagingContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const [before] = yield* npmPackageContent.detect("/project");
          yield* fs.writeFileString(metadataPath, installed("19.0.0", "@acme/skills/unrelated"));
          const [after] = yield* npmPackageContent.detect("/project");

          expect(before?.purl.version).toBe("18.3.1");
          expect(yield* recommendations(before)).toEqual(
            Option.some([{ ref: "@acme/skills/react-review" }]),
          );
          expect(after?.purl.version).toBe("19.0.0");
          expect(yield* recommendations(after)).toEqual(
            Option.some([{ ref: "@acme/skills/unrelated" }]),
          );
        }),
        {
          files: {
            "/project/package.json": JSON.stringify({ dependencies: { react: "^18" } }),
            [metadataPath]: installed("18.3.1", "@acme/skills/react-review"),
          },
        },
      );
    },
  );
});
