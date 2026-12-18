/** One domain-planned semantic closure, executed by the existing workspace transaction engine. */
import {
  type ProjectionRequirements,
  CurrentProjectionOwners,
  changedContributors,
  combinedOwners,
  planProjections,
  type ClosureProjections,
  type ProjectionStep,
  type ProjectionResult,
  type ChildOutcome,
} from "./aggregate-projection-step.js";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import {
  runWorkspaceTransaction,
  type WorkspaceOperations,
  withDocumentRoundTripBatch,
  retainedPackageKeyForRef,
  type AcceptedResolutionWriterService,
  type DocumentRoundTripBatch,
} from "../workspace-state/index.js";
import { combineNativeLocationOutcomes, type NativeLocationOutcome } from "../locations/index.js";
import {
  refreshNativeRegionReaders,
  type NativeRegionReaderContext,
  type NativeRetentionWitness,
} from "../projection/index.js";
import {
  type WorkspaceTransactionFailure,
  type WorkspaceRestorationIncomplete,
  type WorkspaceTransactionScope,
} from "../settlement/index.js";

import {
  StepFailure,
  stepProposal,
  proposesChange,
  successfulStepState,
  unitIdOf,
  type JobStepArtifact,
  type JobStepResult,
  type PlannedJobStep,
  type ReadyJobStep,
  type WarnJobStep,
} from "../operations/index.js";

const failedStep = (
  label: string,
  result: JobStepResult,
): Effect.Effect<JobStepResult, StepFailure> =>
  result.result === "error"
    ? Effect.fail(
        result.error ??
          new StepFailure({
            category: "internal",
            detail: `${label} failed: ${result.message}`,
          }),
      )
    : Effect.succeed(result);

export interface ReconciliationChild<R> {
  readonly step: ProjectionStep<R>;
  readonly coverage: "eligible" | "ineligible";
}

interface ClosureCoverage {
  readonly applicable: boolean;
  readonly agents: ReadonlyArray<string>;
}

const aggregateClosureCoverage = (
  results: ReadonlyArray<{
    readonly result: JobStepResult;
    readonly coverage: ReconciliationChild<never>["coverage"];
  }>,
  scope: JobStepArtifact["scope"],
): Effect.Effect<ClosureCoverage, StepFailure> =>
  Effect.gen(function* () {
    const applicableArtifacts = results.flatMap(({ result, coverage }) =>
      coverage === "eligible" &&
      result.result === "success" &&
      result.artifact?.agents !== undefined
        ? [result.artifact]
        : [],
    );
    const agents: Array<string> = [];
    for (const artifact of applicableArtifacts) {
      if (artifact.scope !== scope) {
        return yield* new StepFailure({
          category: "internal",
          detail: `Closure coverage spans ${scope} and ${artifact.scope} scopes`,
        });
      }
      const artifactAgents = new Set(artifact.agents);
      for (const target of artifact.targets ?? []) {
        for (const agent of target.agentIds ?? []) {
          if (!artifactAgents.has(agent)) {
            return yield* new StepFailure({
              category: "internal",
              detail: `Closure child target agent ${agent} is absent from its artifact agents`,
            });
          }
        }
      }
      for (const agent of artifact.agents ?? []) {
        if (!agents.includes(agent)) agents.push(agent);
      }
    }
    return { applicable: applicableArtifacts.length > 0, agents };
  });

/**
 * What a reconciliation closure checks before it writes and after it commits. The
 * checks are the planner's, so their failure family and their requirements
 * travel with them rather than being fixed here.
 */
export interface ReconciliationClosureArgs<E, R> {
  readonly toStepFailure: (
    failure: E | StepFailure | WorkspaceTransactionFailure | WorkspaceRestorationIncomplete,
  ) => StepFailure;
  readonly label: string;
  readonly message: string;
  readonly artifact: JobStepArtifact;
  readonly children: ReadonlyArray<ReconciliationChild<R>>;
  readonly projections?: ClosureProjections<R> | undefined;
  readonly documentRoundTrip?: DocumentRoundTripBatch;
  readonly acceptedResolutions?: AcceptedResolutionWriterService["withBatch"];
  readonly nativeReaderContext?: NativeRegionReaderContext;
  /** A stale-candidate check that runs under the transition, before any write. */
  readonly preTransition?: Effect.Effect<void, E, R>;
  /** Capture no-write retention evidence inside the transition, before child mutations. */
  readonly captureNativeRetention?: (
    expected: ReadonlyArray<NativeLocationOutcome>,
  ) => Effect.Effect<ReadonlyArray<NativeRetentionWitness>, E, R>;
  /** The desired-graph predicate the committed transition must satisfy. */
  readonly validate: Effect.Effect<void, E, R>;
  /** Owner readback against planned obligations and actual evidence, before settlement. */
  readonly validateNativeOutputs?: (
    locations: ReadonlyArray<NativeLocationOutcome>,
    expected: ReadonlyArray<NativeLocationOutcome>,
    retained: ReadonlyArray<NativeRetentionWitness>,
  ) => Effect.Effect<void, E, R>;
}

/** Wrap a reconciliation closure's children in one workspace transaction. */
export const buildReconciliationClosure = <E, R>(
  args: ReconciliationClosureArgs<E, R>,
): Effect.Effect<
  PlannedJobStep<
    R | WorkspaceOperations | WorkspaceTransactionScope | FileSystem.FileSystem | Path.Path
  >
> =>
  Effect.sync(() => {
    const transitions = args.children.flatMap(({ step }) => step.transitions ?? []);
    const subjects = args.children.flatMap(({ step }) => step.subjects ?? []);
    const transitionEvidence = {
      ...(subjects.length === 0 ? {} : { subjects }),
      ...(transitions.length === 0 ? {} : { transitions }),
    };
    const plannedNativeLocations = combineNativeLocationOutcomes([
      ...(args.artifact.nativeLocations ?? []),
      ...args.children.flatMap(({ step }) => step.artifact?.nativeLocations ?? []),
    ]);
    const agentOutputStatuses = args.children.flatMap(
      ({ step }) => step.agentOutputStatuses ?? step.artifact?.agentOutputStatuses ?? [],
    );
    const proposals = args.children.map(({ step }) => stepProposal(step));
    const changing = proposals.some(proposesChange);
    const change =
      changing && args.artifact.change === "unchanged" ? "updated" : args.artifact.change;
    const members = args.children.flatMap(({ step }) =>
      step.artifact === undefined
        ? []
        : [
            {
              id: unitIdOf(step),
              label: step.label,
              artifact: step.artifact,
              changed: step.readiness !== "error" && proposesChange(stepProposal(step)),
            },
          ],
    );
    const plannedArtifact: JobStepArtifact = {
      ...args.artifact,
      change: changing ? change : "unchanged",
      ...(members.length === 0 ? {} : { members }),
      ...(agentOutputStatuses.length === 0 ? {} : { agentOutputStatuses }),
      ...(plannedNativeLocations.length === 0 ? {} : { nativeLocations: plannedNativeLocations }),
    };
    const materialPaths = args.children.flatMap(({ step }) => step.materialPaths ?? []);
    const readinessErrors = args.children.flatMap(({ step }) =>
      step.readiness === "error" ? [step.errorMessage] : [],
    );
    if (readinessErrors.length > 0) {
      const blockingConditionIds = args.children.flatMap(({ step }) =>
        step.readiness === "error" ? (step.blockingConditionIds ?? []) : [],
      );
      return {
        readiness: "error",
        label: args.label,
        ...transitionEvidence,
        materialPaths,
        errorMessage: readinessErrors.join("; "),
        artifact: plannedArtifact,
        ...(blockingConditionIds.length === 0 ? {} : { blockingConditionIds }),
      } satisfies PlannedJobStep<
        R | WorkspaceOperations | WorkspaceTransactionScope | FileSystem.FileSystem | Path.Path
      >;
    }

    const readinessWarnings = args.children.flatMap(({ step }) =>
      step.readiness === "warn" ? step.warnings : [],
    );
    const runnableChildren = args.children.filter(
      (
        child,
      ): child is ReconciliationChild<R> & { readonly step: ReadyJobStep<R> | WarnJobStep<R> } =>
        child.step.readiness !== "error",
    );
    const executionPreferences = runnableChildren.flatMap(
      ({ step }) => step.executionPreferences ?? [],
    );
    const exposureRefs = runnableChildren.flatMap(({ step }) => step.exposureRefs ?? []);
    const packageSources = runnableChildren.flatMap(({ step }) => step.packageSources ?? []);
    const run = Effect.gen(function* () {
      const inherited = yield* CurrentProjectionOwners;
      // Grouping combines every participating owner. Nested Packs contribute
      // their canonical changes before the group publishes the combined plans.
      const projections = args.projections?.owners.every(({ type }) =>
        inherited.some((owner) => owner.type === type),
      )
        ? undefined
        : args.projections;
      return yield* runWorkspaceTransaction({
        ...(args.preTransition === undefined
          ? {}
          : { precondition: args.preTransition.pipe(Effect.mapError(args.toStepFailure)) }),
        transition: withDocumentRoundTripBatch(
          (args.acceptedResolutions ?? ((effect) => effect))(
            Effect.gen(function* () {
              const retained =
                args.captureNativeRetention === undefined
                  ? []
                  : yield* args
                      .captureNativeRetention(plannedNativeLocations)
                      .pipe(Effect.mapError(args.toStepFailure));
              const children: ReadonlyArray<ChildOutcome> = yield* Effect.forEach(
                runnableChildren,
                ({ step, coverage }) =>
                  step.run.pipe(
                    Effect.flatMap((result) => failedStep(step.label, result)),
                    Effect.map((result) => ({
                      result,
                      owners: step.projectionOwners ?? [],
                      subjects: step.subjects ?? [],
                      coverage,
                      id: unitIdOf(step),
                      label: step.label,
                    })),
                  ),
                { concurrency: 1 },
              ).pipe(
                Effect.provideService(CurrentProjectionOwners, projections?.owners ?? inherited),
              );
              const publication =
                projections === undefined ? undefined : yield* projections.finalize(children);
              const results = publication?.results ?? children;
              const coverage = yield* aggregateClosureCoverage(results, args.artifact.scope);
              const observedNativeLocations = combineNativeLocationOutcomes([
                ...results.flatMap(({ result }) =>
                  result.result === "success" ? (result.artifact?.nativeLocations ?? []) : [],
                ),
                ...(publication?.nativeLocations ?? []),
              ]);
              const nativeLocations =
                args.nativeReaderContext === undefined
                  ? observedNativeLocations
                  : yield* refreshNativeRegionReaders(
                      observedNativeLocations,
                      args.nativeReaderContext,
                    ).pipe(
                      Effect.mapError(
                        (cause) =>
                          new StepFailure({
                            category: "conflict",
                            detail: `Final native reader observation failed at ${cause.target}: ${cause.reason}`,
                          }),
                      ),
                    );
              return {
                results,
                coverage,
                nativeLocations,
                retained,
                warnings: publication?.warnings ?? [],
              };
            }),
          ).pipe(
            Effect.mapError((cause) =>
              cause instanceof StepFailure
                ? cause
                : new StepFailure({
                    category: "conflict",
                    detail: `Could not commit retained package resolutions: ${cause._tag}`,
                    cause,
                  }),
            ),
          ),
          args.documentRoundTrip,
        ),
        validate: (result) =>
          Effect.gen(function* () {
            yield* args.validate;
            if (args.validateNativeOutputs !== undefined)
              yield* args.validateNativeOutputs(
                result.nativeLocations,
                plannedNativeLocations,
                result.retained,
              );
          }).pipe(Effect.mapError(args.toStepFailure)),
      }).pipe(
        Effect.mapError(args.toStepFailure),
        Effect.map(({ results, coverage, nativeLocations, warnings: projectionWarnings }) => {
          const warnings = results.flatMap(({ result }) =>
            result.result === "success" ? (result.warnings ?? []) : [],
          );
          warnings.push(...projectionWarnings);
          const committed = results.some(
            ({ result }) =>
              result.result === "success" && successfulStepState(result) === "committed",
          );
          const artifact: JobStepArtifact = {
            ...args.artifact,
            change: committed
              ? args.artifact.change === "unchanged"
                ? "updated"
                : args.artifact.change
              : "unchanged",
            nativeLocations,
            members: results.flatMap(({ id, label, result }) =>
              result.result === "success" && result.artifact !== undefined
                ? [
                    {
                      id,
                      label,
                      changed: successfulStepState(result) === "committed",
                      artifact: result.artifact,
                    },
                  ]
                : [],
            ),
          };
          return {
            result: "success",
            message: args.message,
            ...(projections === undefined && args.projections !== undefined
              ? { changedContributors: changedContributors(results) }
              : {}),
            artifact: !coverage.applicable ? artifact : { ...artifact, agents: coverage.agents },
            ...(warnings.length === 0 ? {} : { warnings }),
          } satisfies ProjectionResult;
        }),
      );
    });

    const step = {
      label: args.label,
      ...transitionEvidence,
      materialPaths,
      ...(!changing && proposals.includes("unknown")
        ? { proposal: "unknown" as const }
        : { artifact: plannedArtifact }),
      ...(packageSources.length === 0 ? {} : { packageSources }),
      ...(runnableChildren.some(({ step }) => step.contributesInstructions)
        ? { contributesInstructions: true }
        : {}),
      ...(exposureRefs.length === 0 ? {} : { exposureRefs }),
      ...(executionPreferences.length === 0 ? {} : { executionPreferences }),
      run,
      ...(args.projections === undefined ? {} : { projectionOwners: args.projections.owners }),
    };
    return readinessWarnings.length === 0
      ? { ...step, readiness: "ready" as const }
      : { ...step, readiness: "warn" as const, warnings: readinessWarnings };
  });

/** Both acquired and already present proposed components create dependencies.
 * An error has no proposal. Its accepted subject can still couple a write. */
export const proposedPackageRefs = <R>(step: PlannedJobStep<R>) =>
  step.readiness === "error" ? [] : (step.packageSources ?? []).map(({ ref }) => ref);

/** Collect retention keys for the external packages proposed by a planned step. */
export const retainedPackageKeysForStep = <R>(step: PlannedJobStep<R>) =>
  proposedPackageRefs(step).flatMap((ref) =>
    ref.refType === "workspace" ? [] : [retainedPackageKeyForRef(ref)],
  );

/** A newly encountered dependency can bridge disjoint components. Order
 * the resulting units by their first member and preserve command order
 * within every transition, independent of the order edges were found. */
export const dependentStepGroups = <T>(
  input: ReadonlyArray<{ readonly keys: Set<string>; readonly step: T }>,
) => {
  const groups: Array<{ keys: Set<string>; members: Array<{ index: number; step: T }> }> = [];
  for (const [index, { keys, step }] of input.entries()) {
    const overlaps = groups.filter((group) => [...keys].some((key) => group.keys.has(key)));
    const members = overlaps.flatMap((group) => group.members);
    members.push({ index, step });
    for (const group of overlaps) {
      for (const key of group.keys) keys.add(key);
      groups.splice(groups.indexOf(group), 1);
    }
    groups.push({ keys, members });
  }
  return groups
    .map(({ keys, members }) => {
      const ordered = members.sort((a, b) => a.index - b.index);
      return { keys, first: ordered[0]?.index ?? 0, steps: ordered.map(({ step }) => step) };
    })
    .sort((left, right) => left.first - right.first);
};

/** Retained bytes and all selected consumers in one job settle together. */
export const groupRetainedPackageSteps = <R>(args: {
  readonly steps: ReadonlyArray<ProjectionStep<R>>;
  readonly artifact: JobStepArtifact;
  readonly message: string;
  readonly acceptedResolutions: AcceptedResolutionWriterService["withBatch"];
  readonly toStepFailure: ReconciliationClosureArgs<never, R>["toStepFailure"];
  readonly additionalKeys?: (step: PlannedJobStep<R>) => ReadonlyArray<string>;
}) =>
  Effect.gen(function* () {
    const groups = dependentStepGroups(
      args.steps.map((step) => ({
        step,
        keys: new Set([
          ...retainedPackageKeysForStep(step),
          ...(args.additionalKeys?.(step) ?? []),
        ]),
      })),
    );
    return yield* Effect.forEach(groups, ({ steps }) => {
      const first = steps[0];
      if (first === undefined || steps.length === 1) return Effect.succeed(steps);
      // A known late refusal has no complete proposal. Preserve the earlier
      // members' own integrity checks and error order in the same rollback group.
      const refused = steps.some((step) =>
        step.subjects?.some((subject) => subject.unavailable instanceof StepFailure),
      );
      const owners = refused
        ? []
        : combinedOwners(steps.flatMap((step) => step.projectionOwners ?? []));
      return buildReconciliationClosure<never, R | ProjectionRequirements>({
        projections: planProjections(owners),
        label: steps.map((step) => step.label).join(", "),
        message: args.message,
        artifact: { ...args.artifact, path: first.artifact?.path ?? args.artifact.path },
        children: steps.map((step): ReconciliationChild<R> => {
          // The group is one ordered transaction. Earlier integrity checks
          // may fail before it reaches a rejected selection. The unavailable
          // subject still makes the refusal visible during review.
          if (step.readiness !== "error" || step.failure === undefined)
            return { step, coverage: "eligible" };
          const {
            errorMessage: _message,
            failure,
            blockingConditionIds: _ids,
            artifact: _artifact,
            ...subject
          } = step;
          return {
            coverage: "eligible",
            step: {
              ...subject,
              readiness: "ready",
              proposal: "unknown",
              run: Effect.fail(failure),
            },
          };
        }),
        acceptedResolutions: args.acceptedResolutions,
        validate: Effect.void,
        toStepFailure: args.toStepFailure,
      }).pipe(Effect.map((step) => [step]));
    }).pipe(Effect.map((steps) => steps.flat()));
  });
