import {
  StepFailureConversion,
  buildReconciliationClosure,
  type ReconciliationChild,
  type InstallStepRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
/**
 * Wrapping a targeted update in one atomic ownership transition.
 *
 * A targeted update moves a declaration whose ownership the workspace already
 * settled. Between settling that ownership and applying the advance, the
 * workspace could change underneath: a Pack could be installed, removed, or
 * re-accepted, or the direct declaration could gain or lose a constraint. So
 * the step rechecks the ownership fingerprint under the transition before it
 * writes anything, and validates the ownership it must leave behind before it
 * commits. A context that moved resolves as a stale candidate — a blocked
 * outcome a person reruns — rather than as an error, because nothing is wrong
 * except that the answer is out of date.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import type * as Path from "effect/Path";
import type * as FileSystem from "effect/FileSystem";

import {
  operationPresentation,
  type JobStepResult,
  type Plan,
  type PlannedJobStep,
  installRefused,
} from "@agentxm/workspace-kernel/operations";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceTransactionScope } from "@agentxm/workspace-kernel/settlement";
import {
  resolveTargetedUpdateContext,
  type TargetedUpdateContext,
  type TargetedUpdateContextFailure,
} from "@agentxm/workspace-kernel/resolution";

export const TARGETED_UPDATE_STALE_DETAIL =
  "The targeted update ownership context became stale before apply.";

export const wrapTargetedUpdatePlan = (args: {
  readonly plan: Plan<InstallStepRequirements>;
  readonly context: TargetedUpdateContext;
}): Effect.Effect<
  Plan<InstallStepRequirements>,
  TargetedUpdateContextFailure,
  | StepFailureConversion
  | WorkspaceLocation
  | WorkspaceTransactionScope
  | FileSystem.FileSystem
  | Path.Path
> =>
  Effect.gen(function* () {
    const conversion = yield* StepFailureConversion;
    const location = yield* WorkspaceLocation;
    const children: ReadonlyArray<ReconciliationChild<InstallStepRequirements>> =
      args.plan.jobs.flatMap((job) =>
        job.steps.map((step) => ({
          step,
          coverage: args.context.public.target.type === "knowledge" ? "ineligible" : "eligible",
        })),
      );
    const firstArtifact = children.find((child) => child.step.artifact !== undefined)?.step
      .artifact;
    const artifact = firstArtifact ?? {
      path: args.context.public.target.fqn,
      scope: location.scope,
      change: "updated" as const,
    };
    const { explicitRange } = args.context;
    const observe = resolveTargetedUpdateContext({
      target: args.context.public.target,
      ...(explicitRange === undefined ? {} : { explicitRange }),
    });
    const builtStep = yield* buildReconciliationClosure({
      toStepFailure: conversion.toStepFailure,
      label: args.context.public.target.fqn,
      message: `Updated ${args.context.public.target.fqn}`,
      artifact,
      children,
      preTransition: observe.pipe(
        Effect.flatMap((fresh) =>
          fresh.fingerprint === args.context.fingerprint
            ? Effect.void
            : Effect.fail(
                installRefused({
                  category: "conflict",
                  detail: TARGETED_UPDATE_STALE_DETAIL,
                }),
              ),
        ),
      ),
      validate: observe.pipe(
        Effect.flatMap((actual) =>
          actual.public.blocker === undefined &&
          actual.fingerprint === args.context.expectedFinalFingerprint
            ? Effect.void
            : Effect.fail(
                installRefused({
                  category: "internal",
                  detail:
                    explicitRange === undefined
                      ? "Targeted update changed desired ownership or owning pack evidence"
                      : "Targeted update did not preserve its desired ownership postcondition",
                }),
              ),
        ),
      ),
    });

    // Ownership-context staleness resolves as typed blocking rather than as a
    // step failure, so the operation terminates blocked/stale-candidate.
    const graphStep: PlannedJobStep<InstallStepRequirements> =
      builtStep.readiness === "error"
        ? builtStep
        : {
            ...builtStep,
            run: builtStep.run.pipe(
              Effect.catch((error) =>
                error.category === "conflict" && error.detail === TARGETED_UPDATE_STALE_DETAIL
                  ? Effect.succeed({
                      result: "error",
                      message: TARGETED_UPDATE_STALE_DETAIL,
                      error,
                      blocking: { class: "stale-candidate" },
                    } satisfies JobStepResult)
                  : Effect.fail(error),
              ),
            ),
          };

    return {
      ...args.plan,
      name: `Update ${args.context.public.target.fqn}`,
      description: args.plan.description,
      presentation: operationPresentation(
        { imperative: "update", past: "Updated", gerund: "Updating" },
        args.context.public.target.type,
      ),
      jobs: [{ concurrency: 1, steps: [graphStep] }],
    } satisfies Plan<InstallStepRequirements>;
  });
