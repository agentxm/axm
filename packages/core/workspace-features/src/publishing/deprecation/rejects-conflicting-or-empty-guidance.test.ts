import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";

import { DeprecatePublishedExtension } from "../index.js";
import {
  expectPublishRefused,
  jsonRegistryResponse,
  makeRegistryManagementWorld,
  observedRevision,
  registryTarget,
} from "../test-helpers.js";

describe("Valid deprecation guidance", () => {
  for (const field of ["message", "replacement"] as const) {
    it.effect(`rejects setting and clearing ${field} before reading or writing`, () =>
      Effect.gen(function* () {
        const world = makeRegistryManagementWorld(() => {
          throw new Error("Conflicting flags must not contact the Registry");
        });

        const failure = expectPublishRefused(
          yield* world.provide(
            Effect.flip(
              DeprecatePublishedExtension.deprecate({
                ref: registryTarget,
                reason: Option.some("other"),
                message: field === "message" ? Option.some("Guidance.") : Option.none(),
                replacement:
                  field === "replacement" ? Option.some("@acme/skills/replacement") : Option.none(),
                clearMessage: field === "message",
                clearReplacement: field === "replacement",
              }),
            ),
          ),
        );

        expect(failure.category).toBe("validation");
        expect(world.requests).toEqual([]);
      }),
    );
  }

  it.effect.each([
    { reason: "other", condition: "missing guidance", message: undefined, replacement: undefined },
    { reason: "other", condition: "blank guidance", message: "  ", replacement: undefined },
    { reason: "superseded", condition: "no replacement", message: "Notes", replacement: undefined },
    {
      reason: "obsolete",
      condition: "a replacement",
      message: "Notes",
      replacement: "@acme/skills/replacement",
    },
    { reason: "obsolete", condition: "no message", message: undefined, replacement: undefined },
  ] as const)(
    "reads once and refuses $reason with $condition without writing",
    ({ reason, message, replacement }) =>
      Effect.gen(function* () {
        const world = makeRegistryManagementWorld(() =>
          jsonRegistryResponse({ deprecation: null, revision: observedRevision }),
        );
        const failure = expectPublishRefused(
          yield* world.provide(
            Effect.flip(
              DeprecatePublishedExtension.deprecate({
                ref: registryTarget,
                reason: Option.some(reason),
                message: Option.fromUndefinedOr(message),
                replacement: Option.fromUndefinedOr(replacement),
                clearMessage: false,
                clearReplacement: false,
              }),
            ),
          ),
        );
        expect(failure.category).toBe("validation");
        expect(world.requests.map(({ method }) => method)).toEqual(["GET"]);
      }),
  );
});
