/** Shared acquisition, trust, projection-readiness, and retained-package settlement. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { sourceRefContentKey } from "@agentxm/workspace-kernel/acquisition";
import {
  installRefused,
  type Plan,
  type PlannedJobStep,
} from "@agentxm/workspace-kernel/operations";
import { instructionReadinessDetail } from "@agentxm/workspace-kernel/projection";
import { instructionReadiness } from "./instruction-readiness.js";
import {
  acceptedLockedCanonicalPath,
  verifyPackageRemoval,
  LockfileReader,
  acceptedLockedResolutionRef,
  DesiredStateReader,
  freezeWorkspaceValue,
  usableAcceptedCanonical,
  usableAcceptedCanonicalObservation,
  WorkspaceLocation,
  AcceptedResolutionWriter,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  groupRetainedPackageSteps,
  kernelFailureToStepFailure,
  StepFailureConversion,
} from "@agentxm/workspace-kernel/reconciliation";
import { withPublisherTrust, type ReconstructedAcceptedRef } from "./publisher-binding.js";
import { withSourceSwitches } from "./source-switch.js";

/** Authorities whose accepted ref is reconstructed from the accepted row alone. */
const restoresAcceptedRow = (identity: { readonly authority: string }) =>
  identity.authority === "registry" ||
  identity.authority === "git" ||
  identity.authority === "http" ||
  identity.authority === "path";

/** Install and update settle external acquisitions through the same planner path. */
export const prepareAcquisitionPlan = <R>(input: Plan<R>, reinstall: boolean) =>
  Effect.gen(function* () {
    // Accepted refs this call reconstructs from the phase's accepted rows,
    // each frozen when recorded; publisher trust and the source switch
    // reconstruct only targets missing here.
    const reconstructed: Array<ReconstructedAcceptedRef> = [];
    const conversion = yield* StepFailureConversion;
    // Every acceptance a plan proposes is classified against the accepted
    // resolution here, so the root, per-type, locator, and configured routes
    // share one publisher-trust rule instead of restating it five times.
    const plan = {
      ...input,
      jobs: yield* Effect.forEach(input.jobs, (job) =>
        Effect.gen(function* () {
          const steps = yield* Effect.forEach(job.steps, (planned) =>
            Effect.gen(function* () {
              // The planner's accepted-package observations from this planning
              // phase are taken here and go no further than this settlement.
              if (planned.readiness === "error") {
                if (planned.acceptedContent === undefined) return planned;
                const { acceptedContent: _dropped, ...settled } = planned;
                return settled;
              }
              const { acceptedContent: observedContent, ...step } = planned;
              const refs =
                step.acquisitionRefs ??
                (step.sourceBinding === undefined
                  ? []
                  : [step.sourceBinding.ref, ...(step.sourceBinding.members ?? [])]);
              const boundRefs =
                step.sourceBinding === undefined
                  ? refs
                  : [step.sourceBinding.ref, ...(step.sourceBinding.members ?? [])];
              const targetOf = (ref: ExtensionRef) => ({
                type: ref.type,
                name:
                  ref.type === "mcp-server"
                    ? step.sourceBinding?.extensionType === "mcp-server"
                      ? step.sourceBinding.target
                      : ref.server.name
                    : ref.name,
              });
              const acquisitionRefs = yield* Effect.filter(refs, (ref) =>
                Effect.gen(function* () {
                  if (ref.refType === "workspace") return false;
                  // Only immutable Registry selections may reuse accepted content
                  // here. An install step for a path, Git, or HTTP source still
                  // acquires what its source offers now; an update that finds a
                  // Git or HTTP entry current plans it as a settled step, which
                  // names nothing to acquire.
                  if (reinstall || ref.refType !== "registry") return true;
                  const target = targetOf(ref);
                  const inspectionRefused = (cause: unknown) =>
                    installRefused({
                      category: "internal",
                      detail: `Accepted content for ${ref.name} could not be inspected`,
                      cause,
                    });
                  const offersOtherContent = (accepted: Option.Option<ExtensionRef>) =>
                    Option.isNone(accepted) ||
                    accepted.value.refType !== "registry" ||
                    sourceRefContentKey(accepted.value) !== sourceRefContentKey(ref);
                  // An observation the planner made of exactly this package in
                  // this phase decides as observing it again would.
                  const observed = observedContent?.find(
                    ({ type, name }) => type === target.type && name === target.name,
                  );
                  const planned =
                    observed === undefined
                      ? undefined
                      : Effect.succeed(observed.usable !== undefined);
                  const observeUsable =
                    planned ??
                    usableAcceptedCanonical(target).pipe(
                      Effect.mapError(inspectionRefused),
                      Effect.map(Option.isSome),
                    );
                  // A usable package of a node restoring its accepted row
                  // restores exactly the ref reconstructed from that row, so
                  // its observation alone decides.
                  const observeRestorable =
                    planned ??
                    usableAcceptedCanonicalObservation(target).pipe(
                      Effect.mapError(inspectionRefused),
                      Effect.map(Option.isSome),
                    );
                  // A sourced Registry, Git, HTTP, or path node restores exactly
                  // the ref its accepted row records. When that ref already
                  // offers other content, the proposal acquires whatever the
                  // accepted copy holds, so the copy is observed only for the
                  // accepted content itself.
                  const desired = (yield* (yield* DesiredStateReader)
                    .graph()
                    .pipe(Effect.mapError(inspectionRefused))).nodes.find(
                    (node) => node.type === target.type && node.name === target.name,
                  );
                  if (desired?.source !== undefined && restoresAcceptedRow(desired.identity)) {
                    const recorded = yield* Effect.result(acceptedLockedResolutionRef(target));
                    if (Result.isSuccess(recorded)) {
                      if (Option.isSome(recorded.success))
                        reconstructed.push(
                          freezeWorkspaceValue({ ...target, ref: recorded.success.value }),
                        );
                      if (offersOtherContent(recorded.success)) return true;
                      return !(yield* observeRestorable);
                    }
                  }
                  if (!(yield* observeUsable)) return true;
                  const accepted = yield* acceptedLockedResolutionRef(target).pipe(
                    Effect.mapError((cause) =>
                      installRefused({
                        category: "internal",
                        detail: `Accepted resolution for ${ref.name} could not be read`,
                        cause,
                      }),
                    ),
                  );
                  return offersOtherContent(accepted);
                }),
              );
              // Check replacement authority before offering the write. A damaged
              // root blocks only this unit, leaving independent updates eligible.
              const canonicalPaths: Array<string> = [];
              for (const ref of boundRefs) {
                const target = targetOf(ref);
                const unreadable = (cause: unknown) =>
                  installRefused({
                    category: "internal",
                    detail: `Accepted path for ${ref.name} could not be read`,
                    cause,
                  });
                const prior = yield* acceptedLockedCanonicalPath(target).pipe(
                  Effect.mapError(unreadable),
                );
                if (Option.isNone(prior)) continue;
                canonicalPaths.push(prior.value);
                if (
                  !acquisitionRefs.some(
                    (candidate) => candidate.type === ref.type && candidate.name === ref.name,
                  )
                )
                  continue;
                const row = yield* (yield* LockfileReader)
                  .acceptedEntry(target.type, target.name)
                  .pipe(Effect.mapError(unreadable));
                const verified = yield* Effect.result(
                  verifyPackageRemoval(prior.value, Option.getOrUndefined(row)),
                );
                if (Result.isFailure(verified)) {
                  return {
                    ...(step.key === undefined ? {} : { key: step.key }),
                    ...(step.subjects === undefined
                      ? {}
                      : {
                          subjects: step.subjects.map((subject) => ({
                            ...subject,
                            unavailable: "planning-error" as const,
                          })),
                        }),
                    label: step.label,
                    readiness: "error" as const,
                    errorMessage: kernelFailureToStepFailure(verified.failure).detail,
                  } satisfies PlannedJobStep<R>;
                }
              }
              return {
                ...step,
                acquisitionRefs,
                materialPaths: [...(step.materialPaths ?? []), ...canonicalPaths],
              };
            }),
          );
          return { ...job, steps };
        }),
      ),
    };
    const shared = freezeWorkspaceValue(reconstructed);
    const trusted = yield* withPublisherTrust(plan, shared);
    const sourceAware = yield* withSourceSwitches(trusted, shared);
    // Standalone components have their own unit IDs. An unkeyed Pack
    // closure prepares its members together. A held selector writes nothing.
    const touchesInstructionSurface = (step: PlannedJobStep<R>) =>
      step.settled === undefined &&
      (step.requiresInstructionReadiness === true ||
        (step.key !== undefined &&
          step.subjects?.some(
            ({ type }) => type === "rule" || type === "knowledge" || type === "pack",
          ) === true));
    const hasSharedWriter = sourceAware.jobs.some((job) =>
      job.steps.some(touchesInstructionSurface),
    );
    const readiness = hasSharedWriter ? yield* instructionReadiness : Option.none();
    const gated = Option.isSome(readiness)
      ? {
          ...sourceAware,
          jobs: sourceAware.jobs.map((job) => ({
            ...job,
            steps: job.steps.map((step) =>
              touchesInstructionSurface(step)
                ? {
                    ...(step.key === undefined ? {} : { key: step.key }),
                    ...(step.subjects === undefined ? {} : { subjects: step.subjects }),
                    label: step.label,
                    readiness: "error" as const,
                    errorMessage: instructionReadinessDetail(readiness.value),
                    ...(step.artifact === undefined ? {} : { artifact: step.artifact }),
                  }
                : step,
            ),
          })),
        }
      : sourceAware;
    const acceptedWriter = yield* AcceptedResolutionWriter;
    const location = yield* WorkspaceLocation;
    return {
      ...gated,
      jobs: yield* Effect.forEach(gated.jobs, (job) =>
        groupRetainedPackageSteps({
          steps: job.steps,
          artifact: { path: location.baseDir, scope: location.scope, change: "created" },
          message: "Installed retained package components",
          acceptedResolutions: acceptedWriter.withBatch,
          toStepFailure: conversion.toStepFailure,
        }).pipe(Effect.map((steps) => ({ ...job, steps }))),
      ),
    };
  });
