import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { describe, expect, it } from "@effect/vitest";

import {
  AuthClientTest,
  DeviceLoginInteractionTest,
  AuthLoginPresenterTest,
  CredentialStoreTest,
} from "@agentxm/registry-access/testing";

import { RetirePublishedVersion } from "../index.js";
import {
  expectPublishRefused,
  jsonRegistryResponse,
  makeRegistryManagementWorld,
  registryTarget,
  registryTargetPath,
} from "../test-helpers.js";

const registryVersion = `${registryTarget}@1.2.3`;

/** No terminal and no pending request: the write proceeds directly. */

/** The authorization ports every Registry write passes through. */
const withAuthPorts = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.provide(
      Layer.mergeAll(
        AuthClientTest(),
        DeviceLoginInteractionTest().layer,
        AuthLoginPresenterTest().layer,
        CredentialStoreTest(),
      ),
    ),
  );

/** The version record the Registry returns once a version is yanked. */
const yankedVersionResponse = () =>
  jsonRegistryResponse({
    owner: "@acme",
    type: "skill",
    name: "review",
    version: "1.2.3",
    yankedAt: "2026-07-29T00:00:00.000Z",
    yankCategory: "security",
    yankMessage: "Unsafe release.",
    links: { html: "https://agentxm.ai/@acme/skills/review/1.2.3" },
    before: { yankedAt: null, yankCategory: null, yankMessage: null },
    disposition: "changed",
    revision: "acknowledged-version-revision",
  });

describe("Yank selection", () => {
  it.effect("posts one exact version and its guidance before reporting one committed unit", () =>
    Effect.gen(function* () {
      const world = makeRegistryManagementWorld(() => yankedVersionResponse());

      const transition = yield* world.provide(
        withAuthPorts(
          RetirePublishedVersion.yank({
            ref: registryVersion,
            allVersions: false,
            category: "security",
            message: "Unsafe release.",
          }),
        ),
      );

      expect(world.requests).toHaveLength(1);
      expect(world.requests[0]).toMatchObject({
        method: "POST",
        body: { category: "security", message: "Unsafe release." },
      });
      expect(world.requests[0]?.url.pathname).toBe(`${registryTargetPath}/1.2.3/yank`);
      expect(transition).toMatchObject({
        action: "yank",
        fqn: registryTarget,
        version: "1.2.3",
        disposition: "changed",
        // A Registry write is not restorable; the outcome never claims it is.
        restorable: false,
      });
      expect(transition.message).toContain("Exact installs remain available");
    }),
  );

  it.effect("uses the all-available selection and reports the Registry's acknowledged count", () =>
    Effect.gen(function* () {
      const world = makeRegistryManagementWorld(() =>
        jsonRegistryResponse({
          selection: "all-available",
          affectedVersions: ["1.0.0", "1.2.3"],
          futureVersionsAffected: false,
          before: ["1.0.0", "1.2.3"],
          after: [],
          disposition: "changed",
          revision: "acknowledged-collection-revision",
        }),
      );

      const transition = yield* world.provide(
        withAuthPorts(RetirePublishedVersion.yank({ ref: registryTarget, allVersions: true })),
      );

      expect(world.requests).toHaveLength(1);
      expect(world.requests[0]?.url.pathname).toBe(`${registryTargetPath}/versions/yank`);
      expect(world.requests[0]).toMatchObject({
        method: "POST",
        body: { selection: "all-available" },
      });
      expect(transition).toMatchObject({
        affectedVersions: ["1.0.0", "1.2.3"],
        before: ["1.0.0", "1.2.3"],
        after: [],
        revision: "acknowledged-collection-revision",
      });
      expect(transition.message).toContain("2 available versions");
      expect(transition.message).toContain("Future versions are unaffected");
    }),
  );

  for (const ref of [registryTarget, `${registryTarget}@*`]) {
    it.effect(`rejects ${ref} without an exact selection before contacting the Registry`, () =>
      Effect.gen(function* () {
        const world = makeRegistryManagementWorld(() => {
          throw new Error("Invalid selection must not contact the Registry");
        });

        const failure = yield* world.provide(
          withAuthPorts(Effect.flip(RetirePublishedVersion.yank({ ref, allVersions: false }))),
        );

        expect(expectPublishRefused(failure).category).toBe("validation");
        expect(world.requests).toEqual([]);
      }),
    );
  }
});
