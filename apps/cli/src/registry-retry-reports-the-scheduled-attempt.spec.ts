import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as TestClock from "effect/testing/TestClock";
import { operationPresentation, publishPhaseStarted } from "@agentxm/workspace-kernel/operations";
import { RegistryRequestObservation, type RegistryRetryWait } from "@agentxm/registry-client";
import { defineSpecification } from "@agentxm/specification-metadata";
import { makeVerbosityLayer, type VerbosityLevel } from "./cli-flags/index.js";
import { withLiveOperation } from "./operation-lifecycle.js";
import { ScreenLoggerLive } from "./screen/index.js";
import { makeTestScreen, rendered } from "./test-support/test-screen.js";

export const specification = defineSpecification({
  requirement: "cli/registry-retry-reports-the-scheduled-attempt",
  title: "An automatic registry retry tells people what will happen next",
  statement:
    "For each scheduled registry retry, AXM shall give people one notice naming the task, delay, next attempt and attempt limit, omit it in quiet mode, reserve raw request diagnostics for human debug output and preserve the corresponding machine wait and wait-end events when progress is enabled.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics", "machine-automation"],
  boundary: "memory",
  boundaryRationale:
    "The production operation observer and logger write to in-memory streams from a supplied retry decision. The registry request policy owns scheduling and the in-flight attempt is a separate observation.",
  methods: ["example"],
  derivedFrom: [
    "cli/retried-work-names-the-attempt-in-flight",
    "packages/supporting/registry-client/src/request-policy.test.ts",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const check: RegistryRetryWait = {
  requestId: "request-id",
  operation: "check extension",
  purpose: "existence",
  delayMillis: 2_000,
  nextAttempt: 2,
  maxAttempts: 3,
};

const report = (retry: RegistryRetryWait, level: VerbosityLevel, machine = false) =>
  Effect.gen(function* () {
    const screen = makeTestScreen({ machine, quiet: level === "quiet" });
    yield* withLiveOperation(
      { name: "Install extensions", mode: "apply" },
      Effect.gen(function* () {
        const observer = yield* RegistryRequestObservation;
        yield* Effect.logDebug("Request details", { delayMillis: retry.delayMillis });
        yield* observer.waiting(retry);
        yield* observer.ended(retry.requestId);
      }),
    ).pipe(
      Effect.provide(
        Layer.merge(
          makeVerbosityLayer(level),
          Layer.provideMerge(ScreenLoggerLive(level), screen.layer),
        ),
      ),
    );
    return screen.state;
  });

describe("A scheduled registry retry", () => {
  it.effect("returns to the active Registry check after a retry wait", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen();
      yield* withLiveOperation(
        {
          name: "Update extensions",
          mode: "preview",
          presentation: operationPresentation({
            imperative: "update",
            past: "Updated",
            gerund: "Updating",
          }),
        },
        Effect.gen(function* () {
          yield* publishPhaseStarted("resolution");
          const observer = yield* RegistryRequestObservation;
          yield* observer.observe(
            "metadata",
            Effect.gen(function* () {
              yield* TestClock.adjust(500);
              expect(rendered(screen.state)).toMatch(/Checking for updates.*Registry metadata/u);
              yield* observer.waiting({ ...check, purpose: "metadata" });
              yield* TestClock.adjust(check.delayMillis);
              expect(rendered(screen.state).match(/Registry metadata/gu)).toHaveLength(1);
              yield* observer.ended(check.requestId);
              yield* TestClock.adjust(125);
              expect(rendered(screen.state).match(/Registry metadata/gu)).toHaveLength(2);
            }),
          );
        }),
      ).pipe(Effect.provide(screen.layer));
      expect(rendered(screen.state).match(/Attempt 2 of 3/gu)).toHaveLength(1);
      expect(rendered(screen.state)).not.toMatch(/request-id|check extension/u);
    }),
  );

  it.effect.each(["normal", "verbose"] as const)(
    "states the next check once at %s detail",
    (level) =>
      Effect.gen(function* () {
        const text = rendered(yield* report(check, level));
        expect(text).toContain("Checking the registry again in 2s");
        expect(text.match(/Attempt 2 of 3/gu)).toHaveLength(1);
        expect(text).not.toMatch(/delayMillis|request-id|check extension|Wait ended/u);
      }),
  );

  it.effect("stays quiet while the registry can retry without help", () =>
    Effect.gen(function* () {
      expect(rendered(yield* report(check, "quiet"))).toBe("");
    }),
  );

  it.effect("distinguishes a download retry and retains diagnostic details in debug", () =>
    Effect.gen(function* () {
      const state = yield* report(
        {
          ...check,
          purpose: "download",
          operation: "download package archive",
          delayMillis: 230,
          nextAttempt: 3,
        },
        "debug",
      );
      expect(rendered(state)).toContain("Retrying the download in 230ms. Attempt 3 of 3");
      expect(rendered(state)).toContain("delayMillis");
    }),
  );

  it.effect("pairs the original machine wait with its end", () =>
    Effect.gen(function* () {
      const { events } = yield* report(check, "normal", true);
      expect(
        events.filter((event) => event._tag === "Waiting" || event._tag === "WaitEnded"),
      ).toMatchObject([
        {
          _tag: "Waiting",
          blockingClass: "external-blocked",
          subject: "registry-retry:request-id",
          detail: "check extension retry 2 of 3 after 2s",
        },
        { _tag: "WaitEnded", subject: "registry-retry:request-id" },
      ]);
    }),
  );
});
