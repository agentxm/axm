import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { VisibilityEvaluationSchema } from "@agentxm/registry-protocol/unstable/publish";

import { ManagePublishedVisibility } from "../index.js";
import { registryTarget, registryTargetPath } from "../test-helpers.js";
import { jsonRegistryResponse } from "../test-helpers.js";
import { makeVisibilityWorld, visibilityEvaluation, visibilityIntent } from "./test-helpers.js";

describe("Visibility intent precedence", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const cases = [
    {
      name: "manifest overrides workspace",
      source: { manifest: "private", workspace: "public" },
      intent: visibilityIntent("manifest", "private"),
    },
    {
      name: "workspace supplies the default",
      source: { workspace: "private" },
      intent: visibilityIntent("workspace", "private"),
    },
    { name: "absent intent remains absent", source: {}, intent: null },
  ] as const;

  for (const scenario of cases) {
    it.effect(scenario.name, () =>
      Effect.gen(function* () {
        const evaluation = visibilityEvaluation(scenario.intent);
        const world = makeVisibilityWorld(() => jsonRegistryResponse(evaluation), scenario.source);
        cleanups.push(world.cleanup);

        const reported = yield* world.provide(ManagePublishedVisibility.status(registryTarget));

        expect(world.requests).toHaveLength(1);
        const request = world.requests[0];
        expect(request?.method).toBe("GET");
        expect(request?.url.pathname).toBe(`${registryTargetPath}/visibility`);
        expect(Object.fromEntries(request?.url.searchParams ?? [])).toEqual(
          scenario.intent === null
            ? {}
            : {
                intentVisibility: scenario.intent.value,
                intentSource: scenario.intent.source,
                intentFingerprint: scenario.intent.fingerprint,
              },
        );
        const encoded = yield* Schema.encodeUnknownEffect(VisibilityEvaluationSchema)(reported);
        expect(encoded).toEqual(evaluation);
      }),
    );
  }
});
