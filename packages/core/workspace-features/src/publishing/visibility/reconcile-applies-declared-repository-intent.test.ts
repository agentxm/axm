import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { VisibilityMutationResultSchema } from "@agentxm/registry-protocol/unstable/publish";

import { ManagePublishedVisibility } from "../index.js";
import {
  expectPublishRefused,
  jsonRegistryResponse,
  observedRevision,
  registryProblem,
  registryTarget,
} from "../test-helpers.js";
import {
  makeVisibilityWorld,
  visibilityEvaluation,
  visibilityIntent,
  type VisibilityWorldOptions,
} from "./test-helpers.js";

describe("Repository visibility reconciliation", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  for (const [source, rejected] of [
    ["manifest", false],
    ["manifest", true],
    ["workspace", false],
  ] as const) {
    it.effect(
      `${source} intent ${rejected ? "retains a rejected precondition" : "carries its source fingerprint"}`,
      () =>
        Effect.gen(function* () {
          const intent = visibilityIntent(source, "private");
          const authority = { kind: "repository", source, fingerprint: intent.fingerprint };
          const mutation = {
            target: registryTarget,
            before: "public",
            after: "private",
            authority,
            result: "changed",
            revision: "opaque-new-revision",
          };
          const world = makeVisibilityWorld(
            (request) =>
              request.method === "GET"
                ? jsonRegistryResponse(visibilityEvaluation(intent))
                : rejected
                  ? registryProblem("conflict", 412)
                  : jsonRegistryResponse(mutation),
            source === "manifest"
              ? { manifest: "private", workspace: "public" }
              : { workspace: "private" },
          );
          cleanups.push(world.cleanup);

          const outcome = yield* world.provide(
            ManagePublishedVisibility.reconcile({ target: registryTarget }).pipe(Effect.exit),
          );

          expect(outcome._tag).toBe(rejected ? "Failure" : "Success");
          expect(world.requests.map(({ method }) => method)).toEqual(["GET", "PATCH"]);
          expect(world.requests[1]).toMatchObject({
            ifMatch: observedRevision,
            body: {
              target: registryTarget,
              visibility: "private",
              revision: observedRevision,
              authority,
            },
          });
          if (!rejected && outcome._tag === "Success") {
            const encoded = yield* Schema.encodeUnknownEffect(VisibilityMutationResultSchema)(
              outcome.value.mutation,
            );
            expect(encoded).toEqual(mutation);
          }
        }),
    );
  }

  for (const failure of ["absent-intent", "user-scope", "not-established"] as const) {
    it.effect(`rejects ${failure} before writing`, () =>
      Effect.gen(function* () {
        const source: VisibilityWorldOptions =
          failure === "absent-intent"
            ? {}
            : { manifest: "private", scope: failure === "user-scope" ? "user" : "project" };
        const world = makeVisibilityWorld(
          () =>
            jsonRegistryResponse(
              visibilityEvaluation(visibilityIntent("manifest", "private"), null),
            ),
          source,
        );
        cleanups.push(world.cleanup);

        const failed = yield* world.provide(
          Effect.flip(ManagePublishedVisibility.reconcile({ target: registryTarget })),
        );

        expect(expectPublishRefused(failed).category).toBe(
          failure === "not-established" ? "not_found" : "validation",
        );
        expect(world.requests.map(({ method }) => method)).toEqual(
          failure === "not-established" ? ["GET"] : [],
        );
      }),
    );
  }
});
