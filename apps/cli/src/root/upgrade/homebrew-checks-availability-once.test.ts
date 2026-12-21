import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import * as NodeServices from "@effect/platform-node/NodeServices";

import { LOCAL_VERSION } from "@agentxm/cli-maintenance/self-update/testing/native";
import { runUpgradeTrial } from "../../test-support/upgrade-observation.js";

describe("Homebrew availability observation", () => {
  // A refresh that takes seconds is still one healthy refresh, not a reason to poll.
  it.effect("returns formula lag after one healthy refresh lasting 5000 milliseconds", () => {
    const delay = 5_000;
    return Effect.gen(function* () {
      const { assessment, calls, events } = yield* runUpgradeTrial({
        formulaVersion: LOCAL_VERSION,
        refreshDelayMs: delay,
        advanceMs: delay,
      });
      expect(assessment).toMatchObject({
        outcome: "failed",
        disposition: "installer-lagging",
        installerAvailability: { state: "lagging", observedVersion: LOCAL_VERSION },
        mutation: { state: "not-attempted" },
        verification: { state: "not-attempted" },
      });
      expect(calls.filter((call) => call.args[0] === "update")).toHaveLength(1);
      expect(calls.filter((call) => call.args[0] === "info")).toHaveLength(1);
      expect(calls.some((call) => ["upgrade", "reinstall"].includes(call.args[0] ?? ""))).toBe(
        false,
      );
      expect(
        events.filter((event) => event._tag === "Waiting" || event._tag === "WaitEnded"),
      ).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer));
  });
});
