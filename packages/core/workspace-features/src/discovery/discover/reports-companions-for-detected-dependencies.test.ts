import { npmPackageHost } from "../../testing/test-helpers.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as nodePath from "node:path";
import * as fs from "node:fs";

import { discover } from "../discover.js";
import { snapshotTree } from "@agentxm/workspace-kernel/workspace-state/testing";
import { makeRecordedRegistryPort, registryFactoryForClient } from "../test-helpers.js";
import { makeDiscoveryProject } from "../testing.js";

const companion = {
  ref: "@acme/skills/react-review",
  source: { type: "registry", url: "https://extensions.example.test" },
  resolved: true,
  extension: {
    owner: "@acme",
    type: "skill",
    name: "react-review",
    resolution: { type: "registry", version: "1.2.3" },
  },
  attestedBy: ["package", "extension"],
  official: true,
  packageVersionInRange: true,
};

describe("Dependency-backed companion discovery", () => {
  it.effect("runs actual manifest detection and filters an unrelated Registry response", () => {
    const project = makeDiscoveryProject();
    project.writeJson("package.json", {
      dependencies: { react: "18.2.0" },
      devDependencies: { vite: "5.0.0" },
    });
    project.writeJson("node_modules/react/package.json", {
      name: "react",
      version: "18.2.0",
      agentExtensions: [
        {
          ref: "@acme/skills/react-review",
          source: { type: "registry", url: "https://extensions.example.test" },
        },
      ],
    });
    const before = snapshotTree(project.root);
    const registry = makeRecordedRegistryPort(() => ({
      body: {
        results: [
          { purl: "pkg:npm/react", version: "18.2.0", status: "resolved", extensions: [companion] },
          {
            purl: "pkg:npm/unrelated",
            version: "1.0.0",
            status: "resolved",
            extensions: [companion],
          },
        ],
      },
    }));
    return Effect.gen(function* () {
      const client = yield* registry.client;
      const locations: Array<string> = [];
      const result = yield* discover(
        project.root,
        registryFactoryForClient(client, (location) => locations.push(location)),
      );
      expect(result).toMatchObject({
        totalDetected: 2,
        registryAvailable: true,
        packages: [
          {
            detectedPackage: { name: "react", version: "18.2.0" },
            extensions: [
              {
                ref: companion.ref,
                extension: { resolution: { type: "registry", version: "1.2.3" } },
                attestedBy: ["package", "extension"],
                official: false,
              },
            ],
          },
        ],
      });
      expect(registry.requests).toHaveLength(1);
      expect(locations).toEqual(["https://extensions.example.test"]);
      expect(registry.requests[0]).toMatchObject({
        method: "POST",
        body: {
          packages: expect.arrayContaining([
            {
              purl: "pkg:npm/react",
              version: "18.2.0",
              declaredExtensions: [
                {
                  ref: "@acme/skills/react-review",
                  source: { type: "registry", url: "https://extensions.example.test/" },
                },
              ],
            },
          ]),
        },
      });
      expect(snapshotTree(project.root)).toEqual(before);
    }).pipe(Effect.provide(npmPackageHost), Effect.ensuring(Effect.sync(project.cleanup)));
  });

  it.effect("reports an empty project without making a Registry request", () => {
    const project = makeDiscoveryProject();
    const registry = makeRecordedRegistryPort(() => ({ body: { results: [] } }));
    return Effect.gen(function* () {
      const client = yield* registry.client;
      const result = yield* discover(project.root, registryFactoryForClient(client));
      expect(result).toEqual({
        packages: [],
        totalDetected: 0,
        registryAvailable: true,
        diagnostics: [],
        coverage: { local: "complete", community: "not-requested" },
      });
      expect(registry.requests).toEqual([]);
    }).pipe(Effect.provide(npmPackageHost), Effect.ensuring(Effect.sync(project.cleanup)));
  });

  it.effect("an explicit project directory selects its package and leaves both untouched", () => {
    const project = makeDiscoveryProject();
    project.writeJson("package.json", { dependencies: { react: "18.2.0" } });
    project.writeJson("node_modules/react/package.json", { name: "react", version: "18.2.0" });
    project.writeJson("packages/app/package.json", { dependencies: { vite: "5.0.0" } });
    project.writeJson("packages/app/node_modules/vite/package.json", {
      name: "vite",
      version: "5.0.0",
      agentExtensions: [{ ref: "@acme/skills/vite-review" }],
    });
    const requested = nodePath.join(project.root, "packages", "app");
    const before = snapshotTree(project.root);
    const viteCompanion = {
      ref: "@acme/skills/vite-review",
      source: { type: "registry", url: "https://registry.agentxm.ai" },
      resolved: true,
      extension: {
        owner: "@acme",
        type: "skill",
        name: "vite-review",
        resolution: { type: "registry", version: "1.0.0" },
      },
      attestedBy: ["package"],
      official: false,
      packageVersionInRange: true,
    };
    const registry = makeRecordedRegistryPort(() => ({
      body: {
        results: [
          {
            purl: "pkg:npm/vite",
            version: "5.0.0",
            status: "resolved",
            extensions: [viteCompanion],
          },
          {
            purl: "pkg:npm/react",
            version: "18.2.0",
            status: "resolved",
            extensions: [companion],
          },
        ],
      },
    }));
    return Effect.gen(function* () {
      const client = yield* registry.client;
      const result = yield* discover(requested, registryFactoryForClient(client));
      expect(result).toMatchObject({
        totalDetected: 1,
        registryAvailable: true,
        packages: [
          {
            detectedPackage: { name: "vite", version: "5.0.0" },
            extensions: [{ ref: viteCompanion.ref, resolved: true, official: false }],
          },
        ],
      });
      expect(registry.requests).toHaveLength(1);
      expect(registry.requests[0]).toMatchObject({
        method: "POST",
        body: {
          packages: [
            {
              purl: "pkg:npm/vite",
              version: "5.0.0",
              declaredExtensions: [
                {
                  ref: "@acme/skills/vite-review",
                  source: { type: "registry", url: "https://registry.agentxm.ai/" },
                },
              ],
            },
          ],
        },
      });
      expect(snapshotTree(project.root)).toEqual(before);
    }).pipe(Effect.provide(npmPackageHost), Effect.ensuring(Effect.sync(project.cleanup)));
  });
  it.effect("uses installed versions and alias locations in a hoisted project", () => {
    const project = makeDiscoveryProject();
    project.writeJson("packages/app/package.json", {
      dependencies: {
        modern: "npm:react@^18.0.0",
        legacy: "npm:react@^17.0.0",
        mirror: "npm:react@^18.0.0",
        absent: "^1.0.0",
      },
    });
    for (const [alias, version] of [
      ["modern", "18.3.1"],
      ["legacy", "17.0.2"],
      ["mirror", "18.3.1"],
    ]) {
      project.writeJson(`node_modules/${alias}/package.json`, {
        name: "react",
        version,
        agentExtensions: [{ ref: companion.ref, source: companion.source }],
      });
    }
    const before = snapshotTree(project.root);
    const registry = makeRecordedRegistryPort(() => ({
      body: {
        results: [
          {
            purl: "pkg:npm/react",
            version: "17.0.2",
            status: "resolved",
            extensions: [{ ...companion, official: false }],
          },
          { purl: "pkg:npm/react", version: "18.3.1", status: "resolved", extensions: [companion] },
        ],
      },
    }));
    return Effect.gen(function* () {
      const client = yield* registry.client;
      const result = yield* discover(
        nodePath.join(project.root, "packages/app"),
        registryFactoryForClient(client),
      );
      expect(result.totalDetected).toBe(4);
      expect(result.packages).toMatchObject([
        {
          keys: ["legacy"],
          detectedPackage: { name: "react", version: "17.0.2" },
          extensions: [{ official: false }],
        },
        {
          keys: ["mirror"],
          detectedPackage: { name: "react", version: "18.3.1" },
          extensions: [{ official: false }],
        },
        {
          keys: ["modern"],
          detectedPackage: { name: "react", version: "18.3.1" },
          extensions: [{ official: false }],
        },
      ]);
      expect(registry.requests).toHaveLength(1);
      expect(registry.requests[0]?.body).toMatchObject({
        packages: [
          { purl: "pkg:npm/react", version: "17.0.2" },
          { purl: "pkg:npm/react", version: "18.3.1" },
        ],
      });
      expect(snapshotTree(project.root)).toEqual(before);
    }).pipe(Effect.provide(npmPackageHost), Effect.ensuring(Effect.sync(project.cleanup)));
  });

  it.effect(
    "reads linked workspace and explicit local packages from their observed locations",
    () => {
      const project = makeDiscoveryProject();
      project.writeJson("package.json", {
        dependencies: {
          workspace: "workspace:*",
          file: "file:./packages/file",
          link: "link:./packages/link",
        },
      });
      for (const name of ["workspace", "file", "link"]) {
        project.writeJson(`packages/${name}/package.json`, {
          name: `@acme/${name}`,
          version: "2.1.0",
          agentExtensions: [{ ref: companion.ref, source: companion.source }],
        });
      }
      fs.mkdirSync(nodePath.join(project.root, "node_modules"));
      fs.symlinkSync(
        "../packages/workspace",
        nodePath.join(project.root, "node_modules/workspace"),
        "dir",
      );
      const before = snapshotTree(project.root);
      const registry = makeRecordedRegistryPort(() => ({ body: { results: [] } }));
      return Effect.gen(function* () {
        const client = yield* registry.client;
        const result = yield* discover(project.root, registryFactoryForClient(client));
        expect(result.packages.map((pkg) => pkg.detectedPackage)).toEqual([
          { type: "npm", namespace: "@acme", name: "file", version: "2.1.0" },
          { type: "npm", namespace: "@acme", name: "link", version: "2.1.0" },
          { type: "npm", namespace: "@acme", name: "workspace", version: "2.1.0" },
        ]);
        expect(result.packages.every((pkg) => pkg.extensions[0]?.ref === companion.ref)).toBe(true);
        expect(registry.requests).toHaveLength(1);
        expect(snapshotTree(project.root)).toEqual(before);
      }).pipe(Effect.provide(npmPackageHost), Effect.ensuring(Effect.sync(project.cleanup)));
    },
  );
});
