import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions";
/** Shared acquisition, trust, projection-readiness, and retained-package settlement. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Path from "effect/Path";
import { fromFileLocation } from "@agentxm/host-primitives";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  acquiredDirectoryForRef,
  sourceRefContentKey,
} from "@agentxm/workspace-kernel/acquisition";
import {
  installRefused,
  type Plan,
  type PlanRiskCondition,
  type JobStepArtifact,
  withStepArtifact,
  type PlannedPackageSource,
  type AcceptedContentObservation,
  type PlannedJobStep,
} from "@agentxm/workspace-kernel/operations";
import { instructionReadinessDetail } from "@agentxm/workspace-kernel/projection";
import { instructionReadiness } from "./instruction-readiness.js";
import {
  acquiredRootDisplayPath,
  acquiredExtensionDisplayPath,
  acceptedLockedPackage,
  verifyPackageRemoval,
  selectsRetainedPackage,
  observedTreeMatchesAccepted,
  acceptedLockedResolutionRef,
  DesiredStateReader,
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
import { withPublisherTrust } from "./publisher-binding.js";
import { withSourceSwitches } from "./source-switch.js";

/** Authorities whose accepted ref is reconstructed from the accepted row alone. */
const restoresAcceptedRow = (identity: { readonly authority: string }) =>
  identity.authority === "registry" ||
  identity.authority === "git" ||
  identity.authority === "package" ||
  identity.authority === "http" ||
  identity.authority === "path";

/** Select bytes for an already targeted source. Authorization is checked separately. */
const needsAcquisition = (
  { ref, target: name, acquire }: PlannedPackageSource,
  reinstall: boolean,
  observedContent: ReadonlyArray<AcceptedContentObservation> | undefined,
) =>
  Effect.gen(function* () {
    if (!acquire) return false;
    // Registry decisions use release identity. A retained on-disk
    // selection is checked with its bound canonical path below.
    if (reinstall || ref.refType !== "registry") return true;
    const target = { type: ref.type, name };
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
      observed === undefined ? undefined : Effect.succeed(observed.usable !== undefined);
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
    const desired = (yield* DesiredStateReader.graph.pipe(
      Effect.mapError(inspectionRefused),
    )).nodes.find((node) => node.type === target.type && node.name === target.name);
    if (desired?.source !== undefined && restoresAcceptedRow(desired.identity)) {
      const recorded = yield* Effect.result(acceptedLockedResolutionRef(target));
      if (Result.isSuccess(recorded)) {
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
  });

/** Install and update settle external acquisitions through the same planner path. */
export const prepareAcquisitionPlan = <R>(
  input: Plan<R>,
  reinstall: boolean,
  operation: "install" | "update" = "update",
) =>
  Effect.gen(function* () {
    const conversion = yield* StepFailureConversion;
    const path = yield* Path.Path;
    // Every acceptance a plan proposes is classified against the accepted
    // resolution here, so the root, per-type, locator, and configured routes
    // share one publisher-trust rule instead of restating it five times.
    const review: Array<PlanRiskCondition> = [];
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
              const packageSources = yield* Effect.forEach(step.packageSources ?? [], (source) =>
                Effect.map(needsAcquisition(source, reinstall, observedContent), (acquire) => ({
                  ...source,
                  acquire,
                })),
              );
              // Check replacement authority before offering the write. A damaged
              // root blocks only this unit, leaving independent updates eligible.
              const canonicalPaths: Array<string> = [];
              const embedded: Array<NonNullable<JobStepArtifact["embedded"]>[number]> = [];
              for (const source of packageSources) {
                const { ref, target: name } = source;
                const unreadable = (cause: unknown) =>
                  installRefused({
                    category: "internal",
                    detail: `Accepted path for ${ref.name} could not be read`,
                    cause,
                  });
                const prior = yield* acceptedLockedPackage({ type: ref.type, name }).pipe(
                  Effect.mapError(unreadable),
                );
                if (ref.refType === "package" && ref.payload !== undefined) {
                  const before = Option.isSome(prior) ? prior.value.entry : undefined;
                  const previous =
                    before !== undefined && "purl" in before.resolved
                      ? before.resolved.purl
                      : undefined;
                  if (
                    before?.source.type === "package" &&
                    before.source.ecosystem === ref.source.ecosystem &&
                    before.source.key === ref.source.key &&
                    before.source.path === ref.source.path &&
                    before.source.identity === ref.source.identity
                  ) {
                    if (before.identity.owner !== ref.owner || before.identity.name !== ref.name)
                      return yield* installRefused({
                        category: "conflict",
                        detail:
                          "The extension identity changed at " +
                          ref.source.path +
                          ". Select a different source or uninstall the accepted component first.",
                      });
                    if (operation === "install" && previous !== ref.snapshot.purl)
                      return yield* installRefused({
                        category: "conflict",
                        detail:
                          "Already accepted " +
                          previous +
                          ". Use an explicit update to review " +
                          ref.snapshot.purl +
                          ".",
                      });
                  }
                  const content =
                    before === undefined
                      ? "new"
                      : before.treeIntegrity === ref.observedTree
                        ? "unchanged"
                        : "changed";
                  const retained = acquiredExtensionDisplayPath(
                    acquiredRootDisplayPath("project"),
                    ref,
                    toExtensionTypePlural(ref.type),
                    ref.name,
                  );
                  embedded.push({
                    key: ref.source.key,
                    path: ref.source.path,
                    purl: ref.snapshot.purl,
                    retained,
                    ...ref.payload,
                    content,
                    ...(previous === undefined ? {} : { previous }),
                  });
                  if (previous === ref.snapshot.purl && content === "changed")
                    review.push({
                      level: "confirmable",
                      consent: "interactive-only",
                      id: "package-content-changed",
                      detail:
                        previous +
                        " has different content at " +
                        ref.source.path +
                        " under the same release. Review the changed dependency before accepting the replacement.",
                    });
                }
                if (Option.isNone(prior)) continue;
                canonicalPaths.push(prior.value.path);
                if (!source.acquire) continue;
                if (
                  !reinstall &&
                  selectsRetainedPackage(path, ref, prior.value.path, prior.value.entry) &&
                  (yield* observedTreeMatchesAccepted(prior.value.path, prior.value.entry))
                ) {
                  source.acquire = false;
                  continue;
                }
                const verified = yield* Effect.result(
                  verifyPackageRemoval(
                    prior.value.path,
                    prior.value.entry,
                    ref.refType === "local"
                      ? {
                          source: yield* acquiredDirectoryForRef(
                            ref,
                            fromFileLocation(ref.location),
                          ).pipe(Effect.mapError(unreadable)),
                        }
                      : undefined,
                  ),
                );
                if (Result.isFailure(verified)) {
                  const failure = kernelFailureToStepFailure(verified.failure);
                  return {
                    ...(step.key === undefined ? {} : { key: step.key }),
                    ...(step.subjects === undefined
                      ? {}
                      : {
                          subjects: step.subjects.map((subject) => ({
                            ...subject,
                            unavailable: failure,
                          })),
                        }),
                    label: step.label,
                    readiness: "error" as const,
                    errorMessage: failure.detail,
                  } satisfies PlannedJobStep<R>;
                }
              }
              return {
                ...(embedded.length > 0
                  ? withStepArtifact(step, {
                      ...(step.artifact ?? {
                        path: step.label,
                        scope: "project" as const,
                        change: "created" as const,
                      }),
                      embedded,
                    })
                  : step),
                packageSources,
                materialPaths: [...(step.materialPaths ?? []), ...canonicalPaths],
              };
            }),
          );
          return { ...job, steps };
        }),
      ),
    };
    const trusted = yield* withPublisherTrust(
      review.length === 0
        ? plan
        : { ...plan, riskConditions: [...(plan.riskConditions ?? []), ...review] },
    );
    const sourceAware = yield* withSourceSwitches(trusted);
    // Standalone components have their own unit IDs. An unkeyed Pack
    // closure prepares its members together. A held selector writes nothing.
    const touchesInstructionSurface = (step: PlannedJobStep<R>) =>
      step.selectionOnly === undefined &&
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
              step.readiness !== "error" && touchesInstructionSurface(step)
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
