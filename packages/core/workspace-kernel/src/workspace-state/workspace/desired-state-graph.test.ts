import * as Layer from "effect/Layer";
import { PackManifests } from "./pack-manifests.js";
import { McpSourceKey } from "./mcp-source-identity.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { FilesystemPackManifests } from "./adapters/filesystem/pack-manifests.js";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { evaluateDesiredState } from "./desired-state-evaluation.js";
import type { ProspectivePackRef } from "./desired-state-graph.js";
import { desiredStateSettled } from "./desired-state-queries.js";
import {
  captureDesiredStateInputs,
  type CaptureDesiredStateInputsArgs,
} from "./desired-state-reader.js";

const prospectivePack = (
  name: string,
  dependencies: Readonly<Record<string, string>>,
  version = "1.0.0",
): ProspectivePackRef => {
  const manifest = Schema.decodeUnknownSync(PackManifestSchema)({
    owner: "@acme",
    type: "pack",
    name,
    version,
    dependencies,
  });
  return {
    owner: manifest.owner,
    version: manifest.version,
    pack: { name: manifest.name, dependencies: manifest.dependencies },
  };
};

/** The built-in Registry a running AXM always configures. */
const builtInEndpoint = decodeRegistryEndpointSync("https://registry.agentxm.test");
const builtInSources = [{ name: "agentxm", type: "registry" as const, location: builtInEndpoint }];

/** Capture over the filesystem port, then evaluate: the reader's two steps, in a test's hands. */
const evaluate = (args: Omit<CaptureDesiredStateInputsArgs, "manifests">) =>
  Effect.gen(function* () {
    const inputs = yield* captureDesiredStateInputs({
      manifests: yield* PackManifests,
      builtInSources,
      ...args,
    });
    return evaluateDesiredState(inputs);
  });

layer(Layer.provideMerge(FilesystemPackManifests, NodeServices.layer), {
  excludeTestServices: true,
})("desired workspace state graph", (it) => {
  // No case reads an authored Pack document, so no directory needs to exist.
  const root = "/workspace";

  it.effect("does not route an unpinned Registry Pack's prerelease", () =>
    Effect.gen(function* () {
      const graph = yield* evaluate({
        baseDir: root,
        settings: { packs: { reviewers: { source: "@acme/packs/reviewers", enabled: true } } },
        prospectivePacks: [
          prospectivePack("reviewers", { "@acme/skills/review": "^1.0.0" }, "2.0.0-beta.1"),
        ],
      });

      expect(graph.problems).toEqual([expect.objectContaining({ type: "pack-identity-mismatch" })]);
      expect(graph.nodes.some((node) => node.name === "review")).toBe(false);
    }),
  );

  it.effect("binds a Pack member to its declared Registry under the accepted-resolution key", () =>
    Effect.gen(function* () {
      const declared = decodeRegistryEndpointSync("https://registry.example/");
      const configured = decodeRegistryEndpointSync("https://corp.example.test/");
      const manifest = Schema.decodeUnknownSync(PackManifestSchema)({
        owner: "@acme",
        type: "pack",
        name: "platform",
        version: "1.0.0",
        dependencies: {
          "@acme/mcps/context": {
            versionRange: "^1.0.0",
            source: { type: "registry", url: declared.href },
          },
          "@acme/mcps/inherited": "^1.0.0",
        },
      });

      const graph = yield* evaluate({
        baseDir: root,
        settings: { packs: { platform: { source: "corp:@acme/packs/platform", enabled: true } } },
        defaultRegistry: "agentxm",
        registryEndpoints: { corp: configured },
        prospectivePacks: [
          {
            owner: manifest.owner,
            version: manifest.version,
            pack: { name: manifest.name, dependencies: manifest.dependencies },
          },
        ],
      });

      const context = graph.nodes.find((node) => node.name === "context");
      const inherited = graph.nodes.find((node) => node.name === "inherited");
      // The declared endpoint is the member's Registry, and its key is the one
      // the lock row is recorded under, so the closure finds its resolution.
      expect(context?.identity).toEqual({
        authority: "registry",
        fqn: "@acme/mcps/context",
        registry: { sourceName: undefined, endpoint: declared },
      });
      expect(inherited?.identity).toEqual({
        authority: "registry",
        fqn: "@acme/mcps/inherited",
        registry: { sourceName: "corp", endpoint: configured },
      });
      expect(graph.mcpSourceClosures.map((closure) => closure.key)).toEqual(
        [
          McpSourceKey.encode({
            kind: "registry",
            endpoint: declared,
            owner: "@acme",
            name: "context",
          }),
          McpSourceKey.encode({
            kind: "registry",
            endpoint: configured,
            owner: "@acme",
            name: "inherited",
          }),
        ].sort(),
      );
    }),
  );

  it.effect("rejects a three-way conflict even when every pair intersects", () =>
    Effect.gen(function* () {
      const graph = yield* evaluate({
        baseDir: root,
        settings: {
          packs: {
            one: { source: "@acme/packs/one", enabled: true },
            two: { source: "@acme/packs/two", enabled: true },
            three: { source: "@acme/packs/three", enabled: true },
          },
        },
        prospectivePacks: [
          prospectivePack("one", { "@acme/skills/review": "^1.0.0 || ^3.0.0" }),
          prospectivePack("two", { "@acme/skills/review": "^1.0.0 || ^2.0.0" }),
          prospectivePack("three", { "@acme/skills/review": "^2.0.0 || ^3.0.0" }),
        ],
      });

      expect(desiredStateSettled(graph)).toBe(false);
      expect(graph.problems).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "constraint-conflict",
            extensionType: "skill",
            name: "review",
          }),
        ]),
      );
    }),
  );

  it.effect("keeps a member active when another enabled pack still requires it", () =>
    Effect.gen(function* () {
      const graph = yield* evaluate({
        baseDir: root,
        settings: {
          packs: {
            reviewers: { source: "@acme/packs/reviewers", enabled: false },
            maintainers: { source: "@acme/packs/maintainers", enabled: true },
          },
        },
        prospectivePacks: [
          prospectivePack("reviewers", { "@acme/skills/review": "^1.0.0" }),
          prospectivePack("maintainers", { "@acme/skills/review": "^1.0.0" }),
        ],
      });

      const review = graph.nodes.find((node) => node.type === "skill" && node.name === "review");
      expect(review?.enabled).toBe(true);
      expect(review?.origins).toEqual([
        expect.objectContaining({
          type: "pack",
          pack: { authority: "registry", fqn: "@acme/packs/maintainers" },
        }),
      ]);
      expect(graph.packMembership).toEqual([
        expect.objectContaining({ pack: "@acme/packs/maintainers", routes: "active" }),
        expect.objectContaining({ pack: "@acme/packs/reviewers", routes: "dormant" }),
      ]);
    }),
  );

  it.effect("never merges an unbound Registry declaration into a bound Pack member", () =>
    Effect.gen(function* () {
      const graph = yield* evaluate({
        baseDir: root,
        settings: {
          skills: { review: { source: "missing:@acme/skills/review@^1.0.0", enabled: true } },
          packs: { platform: { source: "@acme/packs/platform", enabled: true } },
        },
        prospectivePacks: [prospectivePack("platform", { "@acme/skills/review": "^1.0.0" })],
      });

      expect(graph.problems).toContainEqual({
        type: "projection-collision",
        extensionType: "skill",
        name: "review",
        identities: [
          {
            authority: "registry",
            fqn: "@acme/skills/review",
            registry: { sourceName: "missing", endpoint: undefined },
          },
          {
            authority: "registry",
            fqn: "@acme/skills/review",
            registry: { sourceName: "agentxm", endpoint: builtInEndpoint },
          },
        ],
      });
      expect(
        graph.nodes.find((node) => node.name === "review")?.origins.map((origin) => origin.type),
      ).toEqual(["settings"]);
    }),
  );
});
