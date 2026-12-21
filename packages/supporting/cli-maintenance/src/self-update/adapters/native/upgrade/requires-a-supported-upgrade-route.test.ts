import { Yarn } from "../../../domain/index.js";
import { describe, expect, it } from "@effect/vitest";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";

import { runUpgradeTrial } from "../testing.js";

describe("Unsupported in-place upgrade route", () => {
  it.effect("keeps an unsupported Yarn-owned installation and names recovery", () =>
    Effect.gen(function* () {
      const upgrade = yield* runUpgradeTrial({
        method: new Yarn({
          importUrl: "file:///controlled/yarn/axm",
          managerMajorVersion: 4,
        }),
      });
      expect(upgrade.assessment).toMatchObject({
        outcome: "failed",
        disposition: "recovery-required",
        ownership: { method: "yarn" },
        mutation: { state: "not-attempted" },
      });
      expect(upgrade.assessment.recovery.recommendedCommand).not.toBeNull();
      expect(upgrade.calls).toEqual([]);
      expect(upgrade.installMetaWrites).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
