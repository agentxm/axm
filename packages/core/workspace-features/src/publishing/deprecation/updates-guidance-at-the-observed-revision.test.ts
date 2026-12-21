import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { DeprecationTransitionSchema } from "@agentxm/registry-protocol/unstable/registry/schema";

import { DeprecatePublishedExtension } from "../index.js";
import {
  jsonRegistryResponse,
  makeRegistryManagementWorld,
  observedRevision,
  registryTarget,
  registryTargetPath,
} from "../test-helpers.js";

const deprecatedAt = "2026-07-29T00:00:00.000Z";
const replacement = "@acme/skills/replacement";
const acknowledgement = {
  target: registryTarget,
  before: null,
  after: {
    deprecatedAt,
    reason: "superseded",
    message: "Acknowledged guidance.",
    replacement: { status: "available", fqn: replacement },
  },
  disposition: "created",
  revision: "opaque-new-revision",
};

const makeWorld = (current: unknown) =>
  makeRegistryManagementWorld((request) => {
    expect(request.url.pathname).toBe(`${registryTargetPath}/deprecation`);
    return jsonRegistryResponse(
      request.method === "GET"
        ? { deprecation: current, revision: observedRevision }
        : acknowledgement,
    );
  });

describe("Deprecation patch composition", () => {
  const cases = [
    {
      name: "new message",
      current: null,
      reason: Option.some("other" as const),
      message: Option.some("  New guidance.  "),
      replacement: Option.none<string>(),
      clearMessage: false,
      clearReplacement: false,
      expected: { reason: "other", message: "New guidance.", replacement: { kind: "clear" } },
    },
    {
      name: "replacement only",
      current: null,
      reason: Option.some("superseded" as const),
      message: Option.none<string>(),
      replacement: Option.some(replacement),
      clearMessage: false,
      clearReplacement: false,
      expected: {
        reason: "superseded",
        message: null,
        replacement: { kind: "set", fqn: replacement },
      },
    },
    {
      name: "omitted message",
      current: { deprecatedAt, reason: "other", message: "Existing guidance." },
      reason: Option.none(),
      message: Option.none<string>(),
      replacement: Option.some(replacement),
      clearMessage: false,
      clearReplacement: false,
      expected: {
        reason: "other",
        message: "Existing guidance.",
        replacement: { kind: "set", fqn: replacement },
      },
    },
    {
      name: "visible omitted replacement",
      current: {
        deprecatedAt,
        reason: "superseded",
        replacement: { status: "available", fqn: replacement },
      },
      reason: Option.none(),
      message: Option.some("New guidance."),
      replacement: Option.none<string>(),
      clearMessage: false,
      clearReplacement: false,
      expected: {
        reason: "superseded",
        message: "New guidance.",
        replacement: { kind: "set", fqn: replacement },
      },
    },
    {
      name: "concealed omitted replacement",
      current: {
        deprecatedAt,
        reason: "superseded",
        message: "Old guidance.",
        replacement: { status: "unavailable" },
      },
      reason: Option.none(),
      message: Option.some("New guidance."),
      replacement: Option.none<string>(),
      clearMessage: false,
      clearReplacement: false,
      expected: {
        reason: "superseded",
        message: "New guidance.",
        replacement: { kind: "preserve" },
      },
    },
    {
      name: "explicit message clearing",
      current: {
        deprecatedAt,
        reason: "superseded",
        message: "Old guidance.",
        replacement: { status: "available", fqn: replacement },
      },
      message: Option.none<string>(),
      reason: Option.none(),
      replacement: Option.none<string>(),
      clearMessage: true,
      clearReplacement: false,
      expected: {
        reason: "superseded",
        message: null,
        replacement: { kind: "set", fqn: replacement },
      },
    },
    {
      name: "explicit replacement clearing",
      current: {
        deprecatedAt,
        reason: "other",
        message: "Old guidance.",
        replacement: { status: "unavailable" },
      },
      reason: Option.none(),
      message: Option.none<string>(),
      replacement: Option.none<string>(),
      clearMessage: false,
      clearReplacement: true,
      expected: { reason: "other", message: "Old guidance.", replacement: { kind: "clear" } },
    },
  ];

  for (const scenario of cases) {
    it.effect(
      `applies ${scenario.name} conditionally and reports the acknowledged transition`,
      () =>
        Effect.gen(function* () {
          const world = makeWorld(scenario.current);

          const written = yield* world.provide(
            DeprecatePublishedExtension.deprecate({
              ref: registryTarget,
              reason: scenario.reason,
              message: scenario.message,
              replacement: scenario.replacement,
              clearMessage: scenario.clearMessage,
              clearReplacement: scenario.clearReplacement,
            }),
          );

          expect(world.requests.map(({ method }) => method)).toEqual(["GET", "PUT"]);
          expect(world.requests[1]).toMatchObject({
            ifMatch: observedRevision,
            body: scenario.expected,
          });
          expect(
            yield* Schema.encodeUnknownEffect(DeprecationTransitionSchema)(written.transition),
          ).toEqual(acknowledgement);
        }),
    );
  }
});
