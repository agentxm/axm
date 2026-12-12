import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { TelemetryClient } from "../telemetry/index.js";
import {
  CommandSemanticPropertiesLive,
  getCommandSemanticProperties,
  ProductActivityLive,
  setCommandSemanticProperties,
  startProductActivity,
} from "./telemetry.js";

describe("invocation telemetry", () => {
  it.effect("retains disjoint command and lifecycle fields when the result changes", () =>
    Effect.gen(function* () {
      yield* setCommandSemanticProperties({ "cli.outcome": "previewed" });
      yield* Effect.all(
        [
          setCommandSemanticProperties({ "cli.lifecycle.events": 4 }),
          setCommandSemanticProperties({ "cli.scope": "project", "cli.outcome": "applied" }),
        ],
        { concurrency: 2 },
      );
      expect(yield* getCommandSemanticProperties).toEqual({
        "cli.lifecycle.events": 4,
        "cli.scope": "project",
        "cli.outcome": "applied",
      });
    }).pipe(Effect.provide(CommandSemanticPropertiesLive)),
  );

  it.effect("publishes the first activity once across overlapping adapters", () => {
    const events: Array<string> = [];
    const reporter = Layer.succeed(TelemetryClient, {
      invocationId: "test",
      trackEvent: (name) =>
        Effect.sync(() => {
          events.push(name);
        }),
      reportError: () => Effect.void,
      trackSkillInstalls: () => Effect.void,
    });
    return Effect.gen(function* () {
      const start = startProductActivity({ activity: "install", activationEligible: true });
      yield* Effect.all([start, start], { concurrency: 2 });
      expect(events).toEqual(["product_activity_started"]);
    }).pipe(Effect.provide(Layer.merge(ProductActivityLive, reporter)));
  });
});
