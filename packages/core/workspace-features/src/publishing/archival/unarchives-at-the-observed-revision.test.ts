import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { ArchivalTransitionSchema } from "@agentxm/registry-protocol/unstable/registry/schema";

import { ArchivePublishedExtension } from "../index.js";
import {
  jsonRegistryResponse,
  makeRegistryManagementWorld,
  observedRevision,
  registryProblem,
  registryTarget,
  registryTargetPath,
} from "../test-helpers.js";

describe("Conditional extension unarchive", () => {
  const before = { archivedAt: "2026-09-19T00:00:00.000Z", message: "No longer maintained" };
  const transition = {
    target: registryTarget,
    before,
    after: null,
    disposition: "restored",
    revision: "opaque-new-revision",
  };

  for (const rejected of [false, true]) {
    it.effect(rejected ? "does not replay a rejected precondition" : "restores archival", () => {
      const world = makeRegistryManagementWorld((request) =>
        request.method === "GET"
          ? jsonRegistryResponse({ archival: before, revision: observedRevision })
          : rejected
            ? registryProblem("conflict", 412)
            : jsonRegistryResponse(transition),
      );

      return Effect.gen(function* () {
        const outcome = yield* world.provide(
          ArchivePublishedExtension.unarchive(registryTarget).pipe(Effect.exit),
        );

        expect(outcome._tag).toBe(rejected ? "Failure" : "Success");
        expect(world.requests.map(({ method }) => method)).toEqual(["GET", "DELETE"]);
        expect(
          world.requests.every(({ url }) => url.pathname === `${registryTargetPath}/archival`),
        ).toBe(true);
        expect(world.requests[1]?.ifMatch).toBe(observedRevision);
        if (!rejected && outcome._tag === "Success") {
          expect(
            yield* Schema.encodeUnknownEffect(ArchivalTransitionSchema)(outcome.value.transition),
          ).toEqual(transition);
        }
      });
    });
  }
});
