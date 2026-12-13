/**
 * Publisher-change plan shaping.
 *
 * `@agentxm/workspace-kernel/resolution` classifies whether a proposed Registry
 * acceptance replaces an accepted publisher binding. This module turns that
 * classification into plan vocabulary: the per-step warning, the
 * interactive-only risk condition, and the blocking condition raised when an
 * accepted resolution cannot be read at all.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import type * as Path from "effect/Path";

import {
  classifyPublisherBindingTransition,
  describePublisherBindingTransition,
  publisherTransitionWarning,
  type PublisherBindingTransition,
} from "@agentxm/workspace-kernel/resolution";
import type { Plan, PlanRiskCondition, PlannedJobStep } from "@agentxm/workspace-kernel/operations";
import {
  acceptedResolutionRef,
  type DesiredStateReader,
  type LockfileReader,
  type SettingsReader,
  type WorkspaceLocation,
} from "@agentxm/workspace-kernel/workspace-state";

const PUBLISHER_CHANGE_CONDITION_ID = "publisher-ownership-change";

const ACCEPTED_RESOLUTION_UNREADABLE_ID = "accepted-resolution-unreadable";

/**
 * The interactive-only condition a plan carries when any of its steps
 * replaces an accepted publisher binding.
 */
const publisherChangeRiskCondition = (
  transitions: ReadonlyArray<PublisherBindingTransition>,
): PlanRiskCondition | undefined =>
  transitions.length === 0
    ? undefined
    : {
        level: "confirmable",
        consent: "interactive-only",
        id: PUBLISHER_CHANGE_CONDITION_ID,
        detail: `Publisher identity changed for ${transitions
          .map(describePublisherBindingTransition)
          .join(", ")}; confirm only if you trust the current publisher.`,
      };

/** Append the publisher-change condition for the given transitions, if any. */
const withPublisherTrustConditions = <R, O>(
  plan: Plan<R, O>,
  transitions: ReadonlyArray<PublisherBindingTransition>,
): Plan<R, O> => {
  const condition = publisherChangeRiskCondition(transitions);
  return condition === undefined
    ? plan
    : { ...plan, riskConditions: [...(plan.riskConditions ?? []), condition] };
};

const stepWithTransitionWarning = <R, O>(
  step: PlannedJobStep<R, O>,
  transition: PublisherBindingTransition,
): PlannedJobStep<R, O> => {
  const warning = publisherTransitionWarning(transition);
  switch (step.readiness) {
    case "ready": {
      const { message: _message, ...rest } = step;
      return { ...rest, readiness: "warn", warnings: [warning] };
    }
    case "warn":
      return { ...step, warnings: [...step.warnings, warning] };
    case "error":
      return step;
  }
};

/**
 * Classify every proposed Registry acceptance in a plan against the accepted
 * resolutions of the workspace, marking each changing step and attaching the
 * interactive-only condition. When an accepted resolution cannot be read the
 * plan blocks rather than proceeding without the comparison.
 */
export const withPublisherTrust = <R, O>(
  plan: Plan<R, O>,
): Effect.Effect<
  Plan<R, O>,
  never,
  | WorkspaceLocation
  | SettingsReader
  | LockfileReader
  | DesiredStateReader
  | FileSystem.FileSystem
  | Path.Path
> =>
  Effect.gen(function* () {
    const unreadable = new Set<string>();
    const transitionsByKey = new Map<string, PublisherBindingTransition>();
    const jobs = yield* Effect.forEach(plan.jobs, (job) =>
      Effect.gen(function* () {
        const steps = yield* Effect.forEach(job.steps, (step) =>
          Effect.gen(function* () {
            if (step.readiness === "error") return step;
            const changes = new Map<string, PublisherBindingTransition>();
            for (const proposed of step.packageSources ?? []) {
              if (proposed.ref.refType !== "registry") continue;
              const key = `${proposed.ref.type}:${proposed.target}`;
              const accepted = yield* acceptedResolutionRef({
                type: proposed.ref.type,
                name: proposed.target,
              }).pipe(Effect.option);
              if (Option.isNone(accepted)) {
                unreadable.add(key);
                continue;
              }
              const transition = classifyPublisherBindingTransition({
                accepted: accepted.value,
                proposed,
              });
              if (Option.isSome(transition)) {
                changes.set(key, transition.value);
                transitionsByKey.set(key, transition.value);
              }
            }
            return [...changes.values()].reduce<PlannedJobStep<R, O>>(
              stepWithTransitionWarning,
              step,
            );
          }),
        );
        return { ...job, steps };
      }),
    );
    if (transitionsByKey.size === 0 && unreadable.size === 0) return plan;
    const blocked: PlanRiskCondition | undefined =
      unreadable.size === 0
        ? undefined
        : {
            level: "blocked",
            id: ACCEPTED_RESOLUTION_UNREADABLE_ID,
            detail: `The accepted resolution for ${[...unreadable].join(", ")} could not be read, so the proposed publisher binding cannot be checked.`,
            errorCode: "conflict",
          };
    const withTrust = withPublisherTrustConditions({ ...plan, jobs }, [
      ...transitionsByKey.values(),
    ]);
    return blocked === undefined
      ? withTrust
      : { ...withTrust, riskConditions: [...(withTrust.riskConditions ?? []), blocked] };
  });
