import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  type JobStepResult,
  type Plan,
  type StepFailure,
  installRefused,
} from "@agentxm/workspace-kernel/operations";
import { SettingsWriter } from "@agentxm/workspace-kernel/workspace-state";
import { resolveTargetedUpdateContext } from "@agentxm/workspace-kernel/resolution";

import {
  kernelFailureToStepFailure,
  type InstallStepRequirements,
  type StepFailureConversion,
} from "@agentxm/workspace-kernel/reconciliation";
import { makeLifecycleFixture, type LifecycleFixture } from "../testing.js";
import { wrapTargetedUpdatePlan } from "./targeted-plan.js";

const target = {
  type: "skill" as const,
  name: "reviewer",
  fqn: "@acme/skills/reviewer",
};

/** Two configured Registries; a bare declaration binds to `primary`. */
const registries = {
  defaultRegistry: "primary",
  sources: [
    { name: "primary", type: "registry", location: "https://primary.example.com" },
    { name: "mirror", type: "registry", location: "https://mirror.example.com" },
  ],
};

describe("targeted update transaction", () => {
  let workspace: LifecycleFixture;

  beforeEach(() => {
    workspace = makeLifecycleFixture({
      settings: { owner: "@acme", agents: [], ...registries, skills: { reviewer: target.fqn } },
    });
  });

  afterEach(() => {
    workspace.cleanup();
  });

  /** The workspace, its transaction scope, and the platform, over the temp root. */
  const provide = <A, E>(
    effect: Effect.Effect<A, E, InstallStepRequirements | SettingsWriter | StepFailureConversion>,
  ) => workspace.provide(effect).pipe(Effect.provide(NodeServices.layer));

  const planWithStep = (run: Effect.Effect<JobStepResult, StepFailure>) =>
    ({
      _tag: "Plan",
      name: "Update reviewer",
      description: Option.none(),
      jobs: [
        {
          concurrency: 1,
          steps: [{ readiness: "ready", proposal: "updated", label: "reviewer", run }],
        },
      ],
    }) satisfies Plan<InstallStepRequirements>;

  const runnableStep = (plan: Plan<InstallStepRequirements>) => {
    const step = plan.jobs[0]?.steps[0];
    return step === undefined || step.readiness === "error"
      ? Effect.fail(
          installRefused({
            category: "internal",
            detail: "Expected a runnable step",
          }),
        )
      : Effect.succeed(step);
  };

  it.effect("rolls back a member step that violates the ownership postcondition", () =>
    provide(
      Effect.gen(function* () {
        const settingsWriter = yield* SettingsWriter;
        const settingsBefore = workspace.readFile("axm.json");
        const context = yield* resolveTargetedUpdateContext({ target });
        const wrapped = yield* wrapTargetedUpdatePlan({
          plan: planWithStep(
            settingsWriter.removeEntry("skill", target.name).pipe(
              Effect.mapError(kernelFailureToStepFailure),
              Effect.map(() => ({
                result: "success" as const,
                disposition: "committed" as const,
                message: "removed direct intent",
              })),
            ),
          ),
          context,
        });

        const error = yield* (yield* runnableStep(wrapped)).run.pipe(Effect.flip);
        expect(error.category).toBe("internal");
        expect(workspace.readFile("axm.json")).toBe(settingsBefore);
      }),
    ),
  );
});
