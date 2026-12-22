import { describe, expect } from "vitest";
import { it } from "@effect/vitest";

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as PlatformError from "effect/PlatformError";
import { npmPackageHost } from "../testing/test-helpers.js";

import { DiscoverExtensions } from "./discover-extensions.js";
import { DiscoveryRegistryTest, makeDiscoveryProject } from "./testing.js";

describe("./testing.js", () => {
  it.effect(
    "retains a dependency location read failure instead of reporting an empty project",
    () => {
      const project = makeDiscoveryProject();
      project.writeJson("package.json", { dependencies: { react: "^18" } });
      const registry = DiscoveryRegistryTest();
      const failure = PlatformError.systemError({
        _tag: "PermissionDenied",
        module: "FileSystem",
        method: "lstat",
        pathOrDescriptor: "node_modules/react/package.json",
      });
      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const result = yield* DiscoverExtensions.query({ projectDir: project.root }).pipe(
          Effect.provideService(FileSystem.FileSystem, {
            ...fs,
            lstat: (path) =>
              path.includes("node_modules") ? Effect.fail(failure) : fs.lstat(path),
          }),
        );
        expect(result.document).toMatchObject({
          coverage: { local: "incomplete" },
          diagnostics: [{ keys: ["react"], reason: "Could not resolve installed npm package" }],
        });
        expect(registry.requests).toEqual([]);
      }).pipe(
        Effect.provide(registry.layer.pipe(Layer.provideMerge(npmPackageHost))),
        Effect.ensuring(Effect.sync(project.cleanup)),
      );
    },
  );

  it.effect("discovers a project's declared extension over the recorded Registry", () => {
    const project = makeDiscoveryProject();
    project.writeJson("package.json", {
      name: "acme-app",
      version: "1.0.0",
      dependencies: { "@acme/review": "1.0.0" },
    });
    project.writeJson("node_modules/@acme/review/package.json", {
      name: "@acme/review",
      version: "1.0.0",
      agentExtensions: [{ ref: "@acme/skills/review" }],
    });
    const registry = DiscoveryRegistryTest(() => ({
      body: {
        results: [
          {
            purl: "pkg:npm/%40acme/review",
            version: "1.0.0",
            status: "resolved",
            extensions: [
              {
                ref: "@acme/skills/review",
                source: { type: "registry", url: "https://registry.agentxm.ai" },
                resolved: true,
                extension: {
                  owner: "@acme",
                  type: "skill",
                  name: "review",
                  resolution: { type: "registry", version: "1.0.0" },
                },
                attestedBy: ["package"],
                official: false,
                packageVersionInRange: true,
              },
            ],
          },
        ],
      },
    }));
    return Effect.gen(function* () {
      const result = yield* DiscoverExtensions.query({ projectDir: project.root });
      expect(result.document.items.map((entry) => entry.package)).toEqual([
        "pkg:npm/%40acme/review@1.0.0",
      ]);
      expect(result.document.items[0]?.extensions.map((entry) => entry.ref)).toEqual([
        "@acme/skills/review",
      ]);
    }).pipe(
      Effect.provide(registry.layer.pipe(Layer.provideMerge(npmPackageHost))),
      Effect.ensuring(Effect.sync(project.cleanup)),
    );
  });
});
