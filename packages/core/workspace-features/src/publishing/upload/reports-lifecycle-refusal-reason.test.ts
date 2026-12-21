import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  jsonRegistryResponse,
  makeRemotePublishWorld,
  publishDocument,
  remoteRequest,
  runPublish,
} from "../test-helpers.js";

describe("Publication lifecycle refusal evidence", () => {
  const worlds: Array<ReturnType<typeof makeRemotePublishWorld>> = [];
  afterEach(() => {
    for (const world of worlds.splice(0)) world.cleanup();
  });

  for (const reason of ["deleting", "held", "archived"] as const) {
    it.effect(`reports ${reason} as the failed candidate reason`, () =>
      Effect.gen(function* () {
        const world = makeRemotePublishWorld({
          settings: { skills: { review: "workspace" } },
          upload: () =>
            Effect.succeed(
              jsonRegistryResponse(
                {
                  type: "https://registry.agentxm.ai/v1/problems/lifecycle_blocked",
                  title: "Lifecycle Blocked",
                  status: 409,
                  detail: `The extension is ${reason} and cannot perform this action.`,
                  code: "lifecycle_blocked",
                  reason,
                },
                409,
              ),
            ),
        });
        worlds.push(world);
        world.write("skill", { name: "review" });

        const outcome = yield* world.provide(runPublish(remoteRequest()));

        expect(publishDocument(outcome).execution.outcomes).toEqual([
          expect.objectContaining({
            id: "@acme/skills/review",
            action: "error",
            phase: "upload_execution",
            reason,
            status: "failed",
            cause: expect.objectContaining({
              code: "conflict",
              problemCode: "lifecycle_blocked",
              responseStatus: 409,
            }),
          }),
        ]);
      }),
    );
  }
});
