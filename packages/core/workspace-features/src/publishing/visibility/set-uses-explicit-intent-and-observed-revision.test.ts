import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { VisibilityMutationResultSchema } from "@agentxm/registry-protocol/unstable/publish";

import { ManagePublishedVisibility } from "../index.js";
import {
  makeRegistryManagementWorld,
  jsonRegistryResponse,
  observedRevision,
  registryProblem,
  registryTarget,
  registryTargetPath,
} from "../test-helpers.js";
import { visibilityEvaluation } from "./test-helpers.js";

describe("Explicit visibility mutation", () => {
  for (const behavior of ["changed", "already-satisfied", "rejected", "not-established"] as const) {
    it.effect(behavior, () =>
      Effect.gen(function* () {
        const mutation = {
          target: registryTarget,
          before: behavior === "already-satisfied" ? "private" : "public",
          after: "private",
          authority: { kind: "operator" },
          result: behavior === "already-satisfied" ? "already-satisfied" : "changed",
          revision: "opaque-new-revision",
        };
        const world = makeRegistryManagementWorld((request) =>
          request.method === "GET"
            ? jsonRegistryResponse(
                visibilityEvaluation(
                  null,
                  behavior === "not-established"
                    ? null
                    : behavior === "already-satisfied"
                      ? "private"
                      : "public",
                ),
              )
            : behavior === "rejected"
              ? registryProblem("conflict", 412)
              : jsonRegistryResponse(mutation),
        );

        const outcome = yield* world.provide(
          ManagePublishedVisibility.set({ target: registryTarget, visibility: "private" }).pipe(
            Effect.exit,
          ),
        );

        const fails = behavior === "rejected" || behavior === "not-established";
        expect(outcome._tag).toBe(fails ? "Failure" : "Success");
        expect(world.requests[0]?.url.pathname).toBe(`${registryTargetPath}/visibility`);
        expect(world.requests[0]?.url.search).toBe("");
        expect(world.requests.map(({ method }) => method)).toEqual(
          behavior === "not-established" ? ["GET"] : ["GET", "PATCH"],
        );
        if (behavior !== "not-established") {
          expect(world.requests[1]?.url.pathname).toBe(registryTargetPath);
          expect(world.requests[1]).toMatchObject({
            ifMatch: observedRevision,
            body: {
              target: registryTarget,
              visibility: "private",
              revision: observedRevision,
              authority: { kind: "operator" },
            },
          });
        }
        if (!fails && outcome._tag === "Success") {
          const encoded = yield* Schema.encodeUnknownEffect(VisibilityMutationResultSchema)(
            outcome.value.mutation,
          );
          expect(encoded).toEqual(mutation);
        }
      }),
    );
  }
});
