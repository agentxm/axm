import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { SETTINGS_ENTRY_KEYS } from "@agentxm/workspace-kernel/workspace-state";
import { makePublishTarget } from "../testing.js";
import { RegistrySelectionFailed, RegistrySourceUnknown } from "@agentxm/registry-client";
import {
  makePublishWorld,
  makeRemotePublishWorld,
  remoteRequest,
  remotePublicationRegistry,
  publishDocument,
  runPublish,
  type PublishWorld,
} from "../test-helpers.js";
import type { PublishRequest } from "../publish/model.js";
import type { PublishableType } from "../publishable-types.js";

/** The publishable type the target rows author; the target does not depend on it. */
const publicationType = { type: "skill", route: "skills" } as const satisfies {
  readonly type: PublishableType;
  readonly route: string;
};

/**
 * Two configured file Registries — one named `selected`, one named
 * `distractor` — over a workspace authoring three extensions of one type. The
 * distractor is configured first, so a publication that ignored the requested
 * target would land there.
 */
const makeTwoRegistryWorld = (type: typeof publicationType) => {
  const world = makePublishWorld();
  const selected = makePublishTarget(world.root, "selected-target");
  const distractor = makePublishTarget(world.root, "other-target");
  const foreign = "rule";
  world.writeSettings({
    owner: "@acme",
    agents: [],
    defaultRegistry: "selected",
    sources: [
      { name: "distractor", type: "registry", location: distractor.url },
      { name: "selected", type: "registry", location: selected.url },
    ],
    [SETTINGS_ENTRY_KEYS[type.type]]: {
      review: { source: "workspace" },
      redwood: { source: "workspace" },
      unrelated: { source: "workspace" },
    },
    [SETTINGS_ENTRY_KEYS[foreign]]: { review: { source: "workspace" } },
  });
  for (const name of ["review", "redwood", "unrelated"]) world.write(type.type, { name });
  world.write(foreign, { name: "review" });
  return {
    world,
    selected,
    distractor,
    selectedArchives: () =>
      selected
        .storedFiles()
        .filter((file) => file.endsWith(".zip"))
        .sort(),
  };
};

/** A publish request that names no target of its own; the row supplies one. */
const targetedRequest = (overrides: Partial<PublishRequest>): PublishRequest => ({
  selectors: [],
  owners: [],
  types: [],
  excludes: [],
  registry: Option.none(),
  backfill: false,
  acceptWarnings: false,
  preview: false,
  scope: "project",
  visibility: Option.none(),
  includeDependencies: false,
  unattended: true,
  ...overrides,
});

describe("Explicit publication Registry target", () => {
  const worlds: Array<PublishWorld> = [];
  afterEach(() => {
    for (const world of worlds.splice(0)) world.cleanup();
  });

  it.effect("publish preview reports the settings-selected default destination", () =>
    Effect.gen(function* () {
      const fixture = makeTwoRegistryWorld(publicationType);
      worlds.push(fixture.world);

      const outcome = yield* fixture.world.provide(
        runPublish(
          targetedRequest({
            selectors: ["@acme/skills/review"],
            preview: true,
          }),
        ),
      );

      expect(publishDocument(outcome).selection.registry).toBe("selected");
      expect(fixture.selected.storedFiles()).toEqual([]);
      expect(fixture.distractor.storedFiles()).toEqual([]);
    }),
  );

  it.effect("publishes to an explicit HTTP URL without a configured source", () =>
    Effect.gen(function* () {
      const world = makeRemotePublishWorld({ settings: { skills: { review: "workspace" } } });
      worlds.push(world);
      world.write("skill", { name: "review" });
      const outcome = yield* world.provide(runPublish(remoteRequest()));
      expect(publishDocument(outcome).counts.published).toBe(1);
      expect(world.uploads).toHaveLength(1);
      expect(
        world.requests.every((request) => request.url.startsWith(remotePublicationRegistry + "/")),
      ).toBe(true);
    }),
  );

  for (const target of [
    "name",
    "missing-name",
    "file:///unsupported",
    "ftp://example.test",
    "https://user:password@example.test",
    "https://example.test?query=value",
    "https://example.test#fragment",
  ] as const) {
    it.effect(`root publish resolves ${target} before distributing anything`, () =>
      Effect.gen(function* () {
        const fixture = makeTwoRegistryWorld(publicationType);
        worlds.push(fixture.world);

        const request = targetedRequest({
          selectors: ["@acme/skills/review"],
          registry: Option.some(
            target === "name" ? "selected" : target === "missing-name" ? "missing" : target,
          ),
        });

        if (target === "name") {
          const outcome = yield* fixture.world.provide(runPublish(request));
          const archive = "extensions/@acme/skills/review/1.0.0.zip";
          expect(fixture.selectedArchives()).toEqual([archive]);
          expect(publishDocument(outcome).counts.published).toBe(1);
        } else {
          const failure = yield* fixture.world.provide(Effect.flip(runPublish(request)));
          if (target === "missing-name") {
            expect(failure).toBeInstanceOf(RegistrySourceUnknown);
            if (failure instanceof RegistrySourceUnknown) expect(failure.name).toBe("missing");
          } else {
            expect(failure).toBeInstanceOf(RegistrySelectionFailed);
            if (failure instanceof RegistrySelectionFailed)
              expect(failure.detail).toContain("--registry");
          }
          expect(fixture.selected.storedFiles()).toEqual([]);
        }
        expect(fixture.distractor.storedFiles()).toEqual([]);
      }),
    );
  }
});
