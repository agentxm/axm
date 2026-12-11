import { expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { RegistryClientFactory } from "@agentxm/registry-client";
import {
  OfflineHttpClient,
  RegistryClientFactoryTest,
  testRegistryEndpoint,
} from "@agentxm/registry-client/testing";
import { SourceHostProvidersTest, WorkspaceCatalogTest } from "../sources/testing.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import {
  makeConfiguredReleaseAgePolicy,
  observeDeclaredRegistrySelections,
  prepareConfiguredRegistryEntry,
} from "./configured-entry-resolution.js";
import { ReleaseAgePosture } from "./release-age-posture.js";

it.effect(
  "only prefetches complete remote identities and uses the same upstream names during selection",
  () => {
    const file = decodeRegistryEndpointSync("file:///fixture");
    const alias = { name: "personal", source: "@ace/mcps/shared", type: "mcp-server" } as const;
    const skill = { name: "review", source: "@ace/skills/review", type: "skill" } as const;
    const implicit = { ...skill, name: "inferred", source: "@ace/skills" };
    const fromFile = { ...skill, source: "disk:@ace/skills/review" };
    const wrongName = { ...skill, source: "@ace/skills/other" };
    const wrongKind = { ...skill, source: "@ace/mcps/review" };
    const entries = [alias, skill, implicit, fromFile, wrongName, wrongKind];
    return Effect.gen(function* () {
      const factory = yield* RegistryClientFactory;
      let demands: Parameters<typeof factory.observeReadySelections>[0] = [];
      yield* observeDeclaredRegistrySelections(entries).pipe(
        Effect.provideService(RegistryClientFactory, {
          ...factory,
          observeReadySelections: (ready) =>
            Effect.sync(() => {
              demands = ready;
            }),
        }),
      );
      expect(demands).toEqual([
        {
          endpoint: testRegistryEndpoint,
          identity: { owner: "@ace", type: "mcp-server", name: "shared" },
        },
        {
          endpoint: testRegistryEndpoint,
          identity: { owner: "@ace", type: "skill", name: "review" },
        },
      ]);
      const policy = yield* makeConfiguredReleaseAgePolicy();
      for (const entry of [alias, skill, implicit, fromFile]) {
        const result = yield* prepareConfiguredRegistryEntry(
          entry.name,
          entry.source,
          entry.type,
          policy,
        ).pipe(Effect.flatten);
        expect(Option.getOrThrow(result).target).toBe(
          entry === alias ? "@ace/shared" : "@ace/" + entry.name,
        );
      }
      for (const entry of [wrongName, wrongKind]) {
        const failure = yield* prepareConfiguredRegistryEntry(
          entry.name,
          entry.source,
          entry.type,
          policy,
        ).pipe(Effect.flip);
        expect(failure).toMatchObject({
          _tag: "ExtensionResolutionFailed",
          category: "validation",
        });
      }
    }).pipe(
      Effect.scoped,
      Effect.provideService(ReleaseAgePosture, "enforce"),
      Effect.provide(
        SourceHostProvidersTest({
          resolveNamedRegistry: (_source, { owner, name }) =>
            Effect.succeed({ kind: "not_found", target: owner + "/" + name }),
        }),
      ),
      Effect.provide(WorkspaceReadTest({ baseDir: "/fixture" })),
      Effect.provide(
        WorkspaceCatalogTest({
          sources: [
            { type: "registry", name: "agentxm", location: testRegistryEndpoint },
            { type: "registry", name: "disk", location: file },
          ],
        }),
      ),
      Effect.provide(RegistryClientFactoryTest(OfflineHttpClient)),
      Effect.provide(NodeServices.layer),
    );
  },
);
