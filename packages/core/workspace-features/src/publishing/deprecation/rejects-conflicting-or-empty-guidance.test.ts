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

  for (const message of [Option.none<string>(), Option.some("  ")]) {
    it.effect(
      `rejects ${Option.isNone(message) ? "missing" : "blank"} effective guidance after observation without writing`,
      () =>
        Effect.gen(function* () {
          const world = makeRegistryManagementWorld(() =>
            jsonRegistryResponse({ deprecation: null, revision: observedRevision }),
          );

          const failure = expectPublishRefused(
            yield* world.provide(
              Effect.flip(
                DeprecatePublishedExtension.deprecate({
                  ref: registryTarget,
                  reason: Option.some("other"),
                  message,
                  replacement: Option.none(),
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
  }

  for (const testCase of [
    { reason: "superseded", message: Option.some("Notes"), replacement: Option.none<string>() },
    {
      reason: "obsolete",
      message: Option.some("Notes"),
      replacement: Option.some("@acme/skills/replacement"),
    },
    { reason: "obsolete", message: Option.none<string>(), replacement: Option.none<string>() },
  ] as const) {
    it.effect(`rejects invalid ${testCase.reason} guidance before writing`, () =>
      Effect.gen(function* () {
        const world = makeRegistryManagementWorld(() =>
          jsonRegistryResponse({ deprecation: null, revision: observedRevision }),
        );
        const failure = expectPublishRefused(
          yield* world.provide(
            Effect.flip(
              DeprecatePublishedExtension.deprecate({
                ref: registryTarget,
                reason: Option.some(testCase.reason),
                message: testCase.message,
                replacement: testCase.replacement,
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
  }
});
