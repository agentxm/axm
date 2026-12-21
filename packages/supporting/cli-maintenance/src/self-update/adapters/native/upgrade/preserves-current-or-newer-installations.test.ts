import { Npm } from "../../../domain/index.js";
import { describe, expect, it } from "@effect/vitest";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";

import { TARGET_VERSION, runUpgradeTrial } from "../testing.js";

describe("Upgrade version relationships", () => {
  for (const scenario of [
    {
      localVersion: TARGET_VERSION,
      reinstall: false,
      outcome: "no-op",
      disposition: "already-current",
      delegated: false,
    },
    {
      localVersion: TARGET_VERSION,
      reinstall: true,
      outcome: "applied",
      disposition: "reinstalled",
      delegated: true,
    },
    {
      localVersion: "1000.0.0",
      reinstall: false,
      outcome: "no-op",
      disposition: "local-newer",
      delegated: false,
    },
    {
      localVersion: "1000.0.0",
      reinstall: true,
      outcome: "failed",
      disposition: "downgrade-refused",
      delegated: false,
    },
  ])
    it.effect(
      `assesses version ${scenario.localVersion} with reinstall=${scenario.reinstall}`,
      () =>
        Effect.gen(function* () {
          const upgrade = yield* runUpgradeTrial({
            method: new Npm({
              importUrl: "file:///controlled/npm/axm",
              managerOwnedExecutable: "/controlled/npm/axm",
            }),
            reinstall: scenario.reinstall,
            localVersion: scenario.localVersion,
          });
          expect(upgrade.assessment).toMatchObject({
            outcome: scenario.outcome,
            disposition: scenario.disposition,
            mutation: { state: scenario.delegated ? "updated" : "not-attempted" },
          });
          expect(
            upgrade.calls.some((call) => call.executable === "npm" && call.args[0] === "install"),
          ).toBe(scenario.delegated);
          if (!scenario.delegated) expect(upgrade.installMetaWrites).toEqual([]);
        }).pipe(Effect.provide(NodeServices.layer)),
    );
});
