import { NativeEntryRemoval } from "../../locations/index.js";
/**
 * Instruction reconciliation over the workspace: the one observation a
 * caller derives its views from, the readiness preflight that decides
 * whether AXM may write at all, the transaction-scoped transition that
 * reconciles every alias, and the removal that turns management off.
 *
 * These facts live in the projection capability because Rules, Hooks, and
 * Knowledge all contribute to the canonical instruction file. Every writer
 * reconciles the aliases after its shared region changes.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import {
  combineNativeLocationOutcomes,
  nativeUnitReference,
  type NativeLocationOutcome,
} from "../../locations/index.js";
import {
  publicRecoveryValue,
  recoveryOption,
  type AgentOutputStatus,
} from "../../operations/index.js";
import type { ManagedOutputObservation } from "../units.js";
import {
  deriveAgentOutputStatuses,
  type NativeWriteAuthority,
} from "../../agent-adapters/index.js";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  applyProjectionPlans,
  observeObservedPlans,
  observeProjectionPlans,
  projectionPlanExclusionWarnings,
  unobservedProjectionPlans,
  type ObservedProjectionPlans,
  type ProjectionPlan,
} from "../planning.js";

import {
  AcceptedResolutionWriter,
  LockfileReader,
  recordedManagedOutputRows,
  SettingsReader,
  SettingsWriter,
  WorkspaceLocation,
  WorkspaceOperations,
  verifyWorkspaceRead,
  workspaceQuery,
  type ManagedOutputRowChange,
  type WorkspaceLockfileMutationFailure,
  type WorkspaceLockfileReadFailure,
  type WorkspaceSettingsMutationFailure,
  type WorkspaceSettingsReadFailure,
} from "../../workspace-state/index.js";

import { InstructionMaintenanceFailed, type InstructionMaintenanceFailure } from "./errors.js";
import { ManagedOutputOverrides } from "../managed-output-overrides.js";
import {
  applyInstructionProjection,
  replaceableUnrecorded,
  assertInstructionTargetsSafe,
  assertInstructionsGitignoreSafe,
  assertObservedInstructionsGitignoreSafe,
  instructionProjectionIsCurrent,
  observeInstructionProjection,
  removeInstructionsGitignore,
  recordIdenticalInstructionCopies,
  removeManagedInstructionTargets,
  resolveInstructionsConfig,
  syncResult,
  withInstructionRowChanges,
  type InstructionManagedOutputRows,
  type InstructionProjectionSnapshot,
  type InstructionsSyncResult,
  type ObserveInstructionProjectionArgs,
  type ResolvedInstructionsConfig,
} from "./instructions.js";

/**
 * The selected scope's recorded `instructions` rows. Reading decodes the
 * lockfile, so every writer reads them before observing and a lockfile this
 * CLI cannot read refuses before any native write.
 */
export const readInstructionRows: Effect.Effect<
  InstructionManagedOutputRows,
  WorkspaceLockfileReadFailure,
  LockfileReader
> = Effect.flatMap(LockfileReader, (reader) =>
  Effect.map(reader.lockfile, (lockfile) =>
    recordedManagedOutputRows(lockfile.projections, "instructions"),
  ),
);

/**
 * Stage instruction row edits into the caller's accepted-resolution batch.
 * Staging outside a batch is a violated invariant and dies, so a preview path
 * can never write rows and the rows always commit with the native writes.
 */
export const stageInstructionRows = (
  changes: ReadonlyArray<ManagedOutputRowChange>,
): Effect.Effect<
  void,
  WorkspaceLockfileReadFailure | WorkspaceLockfileMutationFailure,
  AcceptedResolutionWriter
> =>
  changes.length === 0
    ? Effect.void
    : Effect.flatMap(AcceptedResolutionWriter, (accepted) => accepted.stageProjections(changes));

/** Explicit overrides for whole-file copies; an omitted one is the invocation's `ManagedOutputOverrides`. */
export interface InstructionOutputOverrides {
  /** Overwrite a differing file at a planned copy path that AXM has no record of writing. */
  readonly replaceUnrecorded?: boolean;
  /** Delete recorded copies even when they were modified since AXM last wrote them. */
  readonly discardModified?: boolean;
}

/** The one observation a caller's planning derives its views from. */
export const observeInstructions = Effect.fn("Instructions.observe")(function* (
  args: {
    readonly config: ResolvedInstructionsConfig;
    /** Symlink capability this caller already probed for the same workspace. */
    readonly symlinkSupported?: boolean;
  } & InstructionOutputOverrides,
): Effect.fn.Return<
  InstructionProjectionSnapshot,
  WorkspaceSettingsReadFailure | WorkspaceLockfileReadFailure,
  | FileSystem.FileSystem
  | Path.Path
  | NativeEntryRemoval
  | SettingsReader
  | WorkspaceLocation
  | LockfileReader
> {
  const location = yield* WorkspaceLocation;
  const settings = yield* SettingsReader;
  const rows = yield* readInstructionRows;
  const agents = yield* settings.configuredAgents;
  // An override the caller does not state is the invocation's own.
  const posture = yield* ManagedOutputOverrides;
  return yield* observeInstructionProjection({
    workspaceRoot: location.baseDir,
    scope: location.scope,
    nativeDirectoryInputs: location.nativeDirectoryInputs,
    configuredAgents: agents,
    config: args.config,
    rows,
    ...(args.symlinkSupported === undefined ? {} : { symlinkSupported: args.symlinkSupported }),
    replaceUnrecorded: args.replaceUnrecorded ?? posture.replaceUnrecorded === true,
    discardModified: args.discardModified ?? posture.discardModified === true,
  });
});

/**
 * The instruction configuration this workspace propagates today, or none
 * when it does not manage instruction files.
 */
export const activeInstructionsConfig = Effect.fn("Instructions.activeConfig")(
  function* (): Effect.fn.Return<
    Option.Option<ResolvedInstructionsConfig>,
    WorkspaceSettingsReadFailure,
    SettingsReader
  > {
    const settings = yield* SettingsReader;
    const value = yield* settings.instructionsConfig;
    if (Option.isNone(value) || value.value === false) {
      return Option.none<ResolvedInstructionsConfig>();
    }
    return Option.some(resolveInstructionsConfig(value.value));
  },
);

/** Whether the observed arrangement already matches the recorded choice. */
export const instructionStateIsCurrent = (snapshot: InstructionProjectionSnapshot): boolean =>
  snapshot.status.missingSources.length === 0 && instructionProjectionIsCurrent(snapshot);

/** The typed failure a readiness preflight can surface. */
export type InstructionReadinessFailure = InstructionMaintenanceFailure;

/** Render the reason an instruction surface is unready for reconciliation. */
export const instructionReadinessDetail = (failure: InstructionReadinessFailure): string =>
  failure._tag === "InstructionMaintenanceFailed"
    ? failure.detail
    : "Instruction reconciliation cannot proceed against the current workspace";

/**
 * The one readiness gate every instruction transition passes. It decides
 * whether AXM may write at all: a differing file AXM has no record of writing
 * at a planned target, or malformed `.gitignore` region fences, stop
 * reconciliation before it can overwrite anything.
 */
export const instructionReconciliationReadiness = Effect.fn("Instructions.reconciliationReadiness")(
  function* (args: {
    readonly snapshot: InstructionProjectionSnapshot;
    readonly workspaceRoot: string;
  }): Effect.fn.Return<
    Option.Option<InstructionReadinessFailure>,
    never,
    FileSystem.FileSystem | Path.Path
  > {
    const result = yield* Effect.result(
      Effect.all(
        [
          assertInstructionTargetsSafe(args.snapshot),
          assertObservedInstructionsGitignoreSafe(args.snapshot, args.workspaceRoot),
        ],
        { concurrency: 1, discard: true },
      ),
    );
    return result._tag === "Success"
      ? Option.none<InstructionReadinessFailure>()
      : Option.some(result.failure);
  },
);

/**
 * Remove every alias the given configuration owns, observing fresh so the
 * decision reflects the workspace at the moment of removal. Used before a new
 * configuration is reconciled, so a changed source filename or alias policy
 * never leaves the old arrangement behind. Refuses on an unowned target like
 * every other path; a modified copy is retained unless `discardModified`.
 */
const removeInstructionTargetsFor = Effect.fnUntraced(function* (
  args: {
    readonly config: ResolvedInstructionsConfig;
    readonly symlinkSupported: boolean;
  } & InstructionOutputOverrides,
): Effect.fn.Return<
  ReadonlyArray<string>,
  | WorkspaceSettingsReadFailure
  | WorkspaceLockfileReadFailure
  | WorkspaceLockfileMutationFailure
  | InstructionMaintenanceFailure,
  | FileSystem.FileSystem
  | Path.Path
  | NativeWriteAuthority
  | NativeEntryRemoval
  | SettingsReader
  | WorkspaceLocation
  | WorkspaceOperations
  | LockfileReader
  | AcceptedResolutionWriter
> {
  const snapshot = yield* verifyWorkspaceRead(observeInstructions(args)).pipe(
    Effect.withSpan("Instructions.observeSuperseded"),
  );
  const removals = yield* removeManagedInstructionTargets({ snapshot, dryRun: false });
  yield* stageInstructionRows(removals.rowChanges);
  return removals.removed;
});

export interface InstructionsReconciliation<A> extends InstructionsSyncResult {
  readonly transition: A;
}

type ReconcileInstructionsArgs = Omit<ObserveInstructionProjectionArgs, "rows">;

/**
 * The configuration a transition replaces. Its preflight is observed in its
 * place, and its owned aliases are removed after the gates and before the
 * transition runs.
 */
interface SupersededInstructionsArgs {
  readonly supersededConfig?: ResolvedInstructionsConfig;
}

type ReconcileRequirements =
  | WorkspaceOperations
  | FileSystem.FileSystem
  | Path.Path
  | NativeWriteAuthority
  | NativeEntryRemoval
  | LockfileReader
  | AcceptedResolutionWriter;

type ReconcileFailure =
  InstructionMaintenanceFailure | WorkspaceLockfileReadFailure | WorkspaceLockfileMutationFailure;

/**
 * Gate, transition, apply, and read back one instruction projection. Rows are
 * read before the preflight and again after the transition, and the applied
 * row edits are staged before the read-back. A superseded configuration's
 * aliases are removed between the gates and the transition, observed afresh
 * with the symlink capability the preflight probed.
 *
 * Run within an accepted-resolution batch. Unsafe targets fail before the
 * transition. Its result is returned as `transition` and its failures propagate.
 * Replacing a prior configuration requires a transition and workspace settings.
 *
 * @example
 * ```ts
 * import { reconcileInstructions } from "@agentxm/workspace-kernel/projection"
 *
 * const refresh = reconcileInstructions({
 *   workspaceRoot: "/workspace",
 *   scope: "project",
 *   configuredAgents: [],
 *   config: { fileName: "AGENTS.md", gitignoreAliases: true }
 * })
 * ```
 */
export function reconcileInstructions<A, E, R>(
  args: ReconcileInstructionsArgs & {
    readonly supersededConfig?: never;
    readonly transition: Effect.Effect<A, E, R>;
  },
): Effect.Effect<InstructionsReconciliation<A>, E | ReconcileFailure, R | ReconcileRequirements>;
export function reconcileInstructions<A, E, R>(
  args: ReconcileInstructionsArgs &
    SupersededInstructionsArgs & { readonly transition: Effect.Effect<A, E, R> },
): Effect.Effect<
  InstructionsReconciliation<A>,
  E | ReconcileFailure | WorkspaceSettingsReadFailure,
  R | ReconcileRequirements | SettingsReader | WorkspaceLocation
>;
export function reconcileInstructions(
  args: ReconcileInstructionsArgs & {
    readonly supersededConfig?: never;
    readonly transition?: undefined;
  },
): Effect.Effect<InstructionsReconciliation<void>, ReconcileFailure, ReconcileRequirements>;
export function reconcileInstructions<A, E, R>(
  args: ReconcileInstructionsArgs &
    SupersededInstructionsArgs & {
      readonly transition?: Effect.Effect<A, E, R> | undefined;
    },
): Effect.Effect<
  InstructionsReconciliation<A | void>,
  E | ReconcileFailure | WorkspaceSettingsReadFailure,
  R | ReconcileRequirements | SettingsReader | WorkspaceLocation
> {
  return Effect.gen(function* () {
    const recorded = yield* readInstructionRows;
    const preflight = yield* observeInstructionProjection({
      ...args,
      rows: recorded,
      config: args.supersededConfig ?? args.config,
    }).pipe(verifyWorkspaceRead, Effect.withSpan("Instructions.preflight"));
    yield* assertInstructionTargetsSafe(preflight);
    yield* assertObservedInstructionsGitignoreSafe(preflight, args.workspaceRoot);
    if (args.supersededConfig !== undefined)
      yield* removeInstructionTargetsFor({
        config: args.supersededConfig,
        symlinkSupported: preflight.symlinkSupported,
        ...(args.replaceUnrecorded === undefined
          ? {}
          : { replaceUnrecorded: args.replaceUnrecorded }),
        ...(args.discardModified === undefined ? {} : { discardModified: args.discardModified }),
      });
    const transition = yield* (args.transition ?? Effect.void).pipe(
      Effect.withSpan("Instructions.transition"),
    );
    const rows = args.transition === undefined ? recorded : yield* readInstructionRows;
    const snapshot =
      args.transition === undefined && args.supersededConfig === undefined
        ? preflight
        : yield* observeInstructionProjection({
            ...args,
            rows,
            symlinkSupported: preflight.symlinkSupported,
          }).pipe(verifyWorkspaceRead, Effect.withSpan("Instructions.afterTransition"));
    const applied = yield* applyInstructionProjection({
      workspaceRoot: args.workspaceRoot,
      config: args.config,
      snapshot,
      dryRun: false,
    }).pipe(Effect.withSpan("Instructions.publishOutputs"));
    yield* stageInstructionRows(applied.rowChanges);
    // The admitted observation already describes the result when there was no output to publish.
    const after =
      applied.written.length ||
      applied.removed.length ||
      applied.retained.length ||
      applied.rowChanges.length
        ? yield* observeInstructionProjection({
            ...args,
            rows: withInstructionRowChanges(rows, applied.rowChanges),
            symlinkSupported: preflight.symlinkSupported,
          }).pipe(verifyWorkspaceRead, Effect.withSpan("Instructions.verifyApplied"))
        : snapshot;
    if (!instructionProjectionIsCurrent(after)) {
      return yield* new InstructionMaintenanceFailed({
        category: "internal",
        detail: "Instruction reconciliation did not reach the desired state",
      });
    }
    return {
      ...syncResult({
        snapshot: after,
        before: snapshot,
        ...applied,
        posture: yield* ManagedOutputOverrides,
      }),
      transition,
    };
  }).pipe(Effect.withSpan("Instructions.reconcile"));
}

/** Read the configuration and its agents in the same workspace observation. */
const instructionRouting = (configuredAgents?: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const config = yield* activeInstructionsConfig();
    if (Option.isNone(config))
      return Option.none<{
        readonly config: ResolvedInstructionsConfig;
        readonly configuredAgents: ReadonlyArray<string>;
      }>();
    const agents = configuredAgents ?? (yield* SettingsReader.configuredAgents);
    return Option.some({ config: config.value, configuredAgents: agents });
  });

/** Bring owned aliases current after a shared-surface write, when management is enabled. */
export const reconcileInstructionAliases = Effect.fn(
  "Instructions.reconcileAliasesAfterSourceWrite",
)(function* (
  options?: {
    readonly configuredAgents?: ReadonlyArray<string>;
    readonly eligibleAgentIds?: ReadonlyArray<string>;
    readonly eligibleTargets?: ReadonlyArray<string>;
    readonly withdrawnSources?: ReadonlyArray<string>;
  } & InstructionOutputOverrides,
): Effect.fn.Return<
  Option.Option<InstructionsSyncResult>,
  WorkspaceSettingsReadFailure | ReconcileFailure,
  ReconcileRequirements | SettingsReader | WorkspaceLocation | WorkspaceOperations
> {
  const routing = yield* workspaceQuery(instructionRouting(options?.configuredAgents));
  if (Option.isNone(routing)) return Option.none<InstructionsSyncResult>();
  const location = yield* WorkspaceLocation;
  const result = yield* reconcileInstructions({
    workspaceRoot: location.baseDir,
    scope: location.scope,
    nativeDirectoryInputs: location.nativeDirectoryInputs,
    ...routing.value,
    ...(options?.withdrawnSources === undefined
      ? {}
      : { withdrawnSources: options.withdrawnSources }),
    ...(options?.eligibleAgentIds === undefined
      ? {}
      : { eligibleAgentIds: options.eligibleAgentIds }),
    ...(options?.eligibleTargets === undefined ? {} : { eligibleTargets: options.eligibleTargets }),
    ...(options?.replaceUnrecorded === undefined
      ? {}
      : { replaceUnrecorded: options.replaceUnrecorded }),
    ...(options?.discardModified === undefined ? {} : { discardModified: options.discardModified }),
  });
  return Option.some<InstructionsSyncResult>(result);
});

/**
 * Record copies AXM has no record of writing that already equal their source,
 * before a shared-surface write changes that source. Without this, the write
 * would leave such a copy differing and unrecorded, and the alias
 * reconciliation that follows would refuse it although preview accepted it.
 */
export const recordInstructionCopiesBeforeSourceWrite = Effect.fn(
  "Instructions.recordBeforeSourceWrite",
)(function* (options?: {
  readonly configuredAgents?: ReadonlyArray<string>;
}): Effect.fn.Return<
  void,
  WorkspaceSettingsReadFailure | ReconcileFailure,
  ReconcileRequirements | SettingsReader | WorkspaceLocation | WorkspaceOperations
> {
  const snapshot = yield* workspaceQuery(
    Effect.gen(function* () {
      const routing = yield* instructionRouting(options?.configuredAgents);
      if (Option.isNone(routing)) return Option.none<InstructionProjectionSnapshot>();
      const location = yield* WorkspaceLocation;
      return Option.some(
        yield* observeInstructionProjection({
          workspaceRoot: location.baseDir,
          scope: location.scope,
          nativeDirectoryInputs: location.nativeDirectoryInputs,
          ...routing.value,
          rows: yield* readInstructionRows,
        }),
      );
    }),
  );
  if (Option.isSome(snapshot))
    yield* stageInstructionRows(yield* recordIdenticalInstructionCopies(snapshot.value));
});

/** How instruction-surface observation reports routes, and for which agents. */
interface InstructionSurfaceObservationOptions {
  readonly view?: "current" | "proposed";
  readonly configuredAgents?: ReadonlyArray<string>;
}

/**
 * Observe shared instruction content with the routes owned by instruction
 * management. The current view reports actual alias entries; only the proposed
 * view includes future alias readers after a declared shared-surface write.
 * The plans' producer observation is consumed when handed over; the routes are
 * always observed.
 */
export const observeObservedInstructionSurfacePlans = Effect.fnUntraced(function* <E, R>(
  observed: ObservedProjectionPlans<E, R>,
  options?: InstructionSurfaceObservationOptions,
): Effect.fn.Return<
  ReadonlyArray<ManagedOutputObservation>,
  E | WorkspaceSettingsReadFailure | WorkspaceLockfileReadFailure | InstructionMaintenanceFailure,
  | R
  | FileSystem.FileSystem
  | Path.Path
  | NativeEntryRemoval
  | SettingsReader
  | WorkspaceLocation
  | LockfileReader
> {
  const observations = yield* observeObservedPlans(observed);
  const proposedLocations = observations
    .filter(
      (observation) =>
        !observation.current &&
        observation.expectedContributors.length > 0 &&
        (observation.unitId === "rule:instructions-region" ||
          observation.unitId === "knowledge:discovery-region"),
    )
    .flatMap((observation) => observation.nativeLocations ?? [])
    .filter(
      (unit) =>
        unit.address.kind === "region" && (unit.state === "created" || unit.state === "updated"),
    );
  const requiredLocations = observations
    .filter(
      (observation) =>
        (observation.unitId === "rule:instructions-region" ||
          observation.unitId === "knowledge:discovery-region") &&
        observation.expectedContributors.length > 0 &&
        (options?.view === "current" || observation.current),
    )
    .flatMap((observation) => observation.nativeLocations ?? [])
    .filter((unit) => unit.address.kind === "region");
  const routeLocations =
    options?.view === "current" ? requiredLocations : [...proposedLocations, ...requiredLocations];
  if (routeLocations.length === 0) return observations;
  const config = yield* activeInstructionsConfig();
  if (Option.isNone(config)) return observations;
  const path = yield* Path.Path;
  const location = yield* WorkspaceLocation;
  const prospectiveRoots = [
    ...new Set(
      routeLocations.flatMap((unit) =>
        unit.aliases
          .filter((alias) => alias.endsWith(path.sep + path.normalize(config.value.fileName)))
          .map((alias) =>
            // User aliases such as ~/.codex/AGENTS.md are routes from one
            // home source, not additional roots for instruction propagation.
            location.scope === "user"
              ? location.baseDir
              : path.resolve(
                  alias,
                  ...path
                    .normalize(config.value.fileName)
                    .split(path.sep)
                    .map(() => ".."),
                ),
          ),
      ),
    ),
  ];
  if (prospectiveRoots.length === 0) return observations;
  const configuredAgents = options?.configuredAgents ?? (yield* SettingsReader.configuredAgents);
  const snapshot = yield* observeInstructionProjection({
    workspaceRoot: location.baseDir,
    scope: location.scope,
    nativeDirectoryInputs: location.nativeDirectoryInputs,
    configuredAgents,
    config: config.value,
    prospectiveRoots,
    rows: yield* readInstructionRows,
    replaceUnrecorded: (yield* ManagedOutputOverrides).replaceUnrecorded === true,
  });
  const requiredRoutes = snapshot.status.items.filter(
    (item) =>
      routeLocations.some(
        (unit) => item.sourceFile === unit.address.path || unit.aliases.includes(item.sourceFile),
      ) &&
      (item.mechanism === "native" || item.mechanism === "symlink" || item.mechanism === "copy"),
  );
  const withCurrentRoutes = (observation: ManagedOutputObservation): ManagedOutputObservation => {
    const targets = new Set(
      requiredRoutes
        .filter((route) =>
          (observation.nativeLocations ?? []).some(
            (unit) =>
              unit.address.kind === "region" &&
              (route.sourceFile === unit.address.path || unit.aliases.includes(route.sourceFile)),
          ),
        )
        .map((route) => route.targetFile),
    );
    // A healthy link is already represented by the region it makes readable.
    // Missing routes and separate copies retain their own instruction entry facts.
    const routes = snapshot.nativeLocations.filter(
      (unit) =>
        unit.address.kind === "entry" &&
        unit.aliases.some((alias) => targets.has(alias)) &&
        (unit.ownership !== "owned" ||
          unit.state !== "unchanged" ||
          unit.proof !== "exact-canonical-source-link"),
    );
    return {
      ...observation,
      nativeLocations: combineNativeLocationOutcomes([
        ...(observation.nativeLocations ?? []),
        ...routes,
      ]),
    };
  };
  if (options?.view === "current") return observations.map(withCurrentRoutes);
  const refusal = yield* instructionReconciliationReadiness({
    snapshot,
    workspaceRoot: location.baseDir,
  });
  if (Option.isSome(refusal)) return yield* refusal.value;
  const willReconcile = proposedLocations.length > 0;
  for (const route of requiredRoutes) {
    const target = snapshot.nativeLocations.find(
      (unit) =>
        unit.address.kind === (route.mechanism === "native" ? "file" : "entry") &&
        unit.aliases.includes(route.targetFile),
    );
    if (
      target === undefined ||
      target.ownership === "unverified" ||
      (target.ownership === "unowned" && !(willReconcile && replaceableUnrecorded(snapshot, route)))
    )
      return yield* new InstructionMaintenanceFailed({
        category: "conflict",
        detail: `Cannot establish the proposed instruction route at ${route.targetFile}`,
      });
    if (
      !willReconcile &&
      (route.health !== "ok" || target.ownership !== "owned" || target.state !== "unchanged")
    )
      return yield* new InstructionMaintenanceFailed({
        category: "conflict",
        detail: `Required instruction route is not current at ${route.targetFile}; run axm sync${location.scope === "user" ? " --scope user" : ""} to restore the configured instruction files.`,
        suggestions: [
          {
            description: "Restore the configured instruction files",
            invocation: {
              command: ["sync"],
              arguments:
                location.scope === "user"
                  ? [recoveryOption("--scope", publicRecoveryValue("user"))]
                  : [],
            },
          },
        ],
      });
  }
  const proposedRoutes = requiredRoutes.filter((route) =>
    proposedLocations.some(
      (unit) => route.sourceFile === unit.address.path || unit.aliases.includes(route.sourceFile),
    ),
  );
  return observations.map((observation): ManagedOutputObservation => {
    if (observation.current) return withCurrentRoutes(observation);
    const nativeLocations = (observation.nativeLocations ?? []).flatMap(
      (unit): ReadonlyArray<NativeLocationOutcome> => {
        if (
          unit.address.kind !== "region" ||
          (unit.state !== "created" && unit.state !== "updated")
        )
          return [unit];
        const routes = proposedRoutes.filter(
          (item) => item.sourceFile === unit.address.path || unit.aliases.includes(item.sourceFile),
        );
        // Existing direct links remain links even when a new link probe fails.
        // A planned copy has its own physical entry and never aliases this region.
        const linked = routes.filter(
          (item) =>
            item.mechanism !== "copy" ||
            item.observedForm === "symlink" ||
            item.observedForm === "broken-link",
        );
        const consumers = [
          ...new Set([...unit.configuredConsumers, ...linked.map((item) => item.agentId)]),
        ].sort();
        const copies = routes
          .filter((item) => !linked.includes(item))
          .flatMap((item) =>
            snapshot.nativeLocations
              .filter(
                (target) =>
                  target.address.kind === "entry" && target.aliases.includes(item.targetFile),
              )
              .map((target): NativeLocationOutcome => ({
                ...target,
                state: target.ownership === "absent" ? "created" : "updated",
                reason:
                  "The instruction owner will copy the proposed canonical content to this separate native entry.",
              })),
          );
        return [
          {
            ...unit,
            aliases: [
              ...new Set([...unit.aliases, ...linked.map((item) => item.targetFile)]),
            ].sort(),
            configuredConsumers: consumers,
            potentialReaders: unit.potentialReaders.filter(
              (agentId) => !consumers.includes(agentId),
            ),
            availability: [
              ...unit.availability,
              ...consumers
                .filter((agentId) => !unit.availability.some((entry) => entry.agentId === agentId))
                .map((agentId) => ({
                  agentId,
                  state: "unverified" as const,
                  reason:
                    "The instruction owner has planned this native route; it is not current before apply.",
                })),
            ],
          },
          ...copies,
          // Creating a link exposes the entire source, including regions
          // owned by another kind. Preserve that entry as its own planned
          // mutation so admission can account for all of its contributors.
          ...linked.flatMap((item) =>
            snapshot.nativeLocations
              .filter(
                (target) =>
                  target.address.kind === "entry" &&
                  target.aliases.includes(item.targetFile) &&
                  target.state !== "unchanged",
              )
              .map((target): NativeLocationOutcome => ({
                ...target,
                state: target.ownership === "absent" ? "created" : "updated",
                reason:
                  "The instruction owner will restore this route to the entire canonical source.",
              })),
          ),
        ];
      },
    );
    return { ...observation, nativeLocations: combineNativeLocationOutcomes(nativeLocations) };
  });
});

/** {@link observeObservedInstructionSurfacePlans} over plans observed fresh. */
export const observeInstructionSurfacePlans = <E, R>(
  plans: ReadonlyArray<ProjectionPlan<void, E, R>>,
  options?: InstructionSurfaceObservationOptions,
) => observeObservedInstructionSurfacePlans(unobservedProjectionPlans(plans), options);

/** Link one selected contributor to the instruction owner's proposed physical units. */
export const plannedInstructionContributorObservation = (args: {
  readonly type: "rule" | "knowledge";
  readonly name: string;
  readonly contributor: string;
  readonly observations: ReadonlyArray<ManagedOutputObservation>;
  readonly agentIds: ReadonlyArray<string>;
  readonly scope: "project" | "user";
}) => {
  const nativeLocations = combineNativeLocationOutcomes(
    args.observations
      .filter((observation) => observation.expectedContributors.includes(args.contributor))
      .flatMap((observation) => observation.nativeLocations ?? []),
  );
  const agentOutputStatuses = deriveAgentOutputStatuses({
    type: args.type,
    name: args.name,
    agentIds: args.agentIds,
    scope: args.scope,
    state: "projected",
    targetState: "enabled",
    installed: true,
  }).map((outcome): AgentOutputStatus => {
    const units = nativeLocations.filter((unit) =>
      unit.configuredConsumers.includes(outcome.agentId),
    );
    if (units.length === 0)
      return outcome.outcome === "unsupported"
        ? outcome
        : {
            ...outcome,
            outcome: "not-applicable",
            reasonCode: "no-applicable-native-unit",
            reason: "The prepared projection has no applicable native unit for this agent.",
            nativeUnits: [],
          };
    return {
      ...outcome,
      outcome: "projected",
      reasonCode: "planned-native-unit",
      reason:
        "The owner has validated the proposed native realization; runtime selection remains unverified.",
      nativeUnits: units.map(nativeUnitReference),
    };
  });
  return { nativeLocations, agentOutputStatuses };
};

/**
 * Apply shared instruction-surface regions, then the aliases depending on their
 * content. A caller whose operation writes another contributor region afterwards
 * defers the aliases to that final reconciliation, so no alias is judged against
 * an intermediate canonical file.
 */
export const applyObservedInstructionSurfacePlans = Effect.fnUntraced(function* <E, R>(
  observed: ObservedProjectionPlans<E, R>,
  aliases: "reconcile" | "deferred" = "reconcile",
): Effect.fn.Return<
  ReadonlyArray<string>,
  E | WorkspaceSettingsReadFailure | ReconcileFailure,
  R | ReconcileRequirements | SettingsReader | WorkspaceLocation | WorkspaceOperations
> {
  const plans = observed.plans;
  const isInstructionUnit = (unitId: string | undefined) =>
    unitId === "rule:instructions-region" || unitId === "knowledge:discovery-region";
  // Only instruction regions decide alias reconciliation. A handed-over
  // observation covers every plan in order; other units' entries are dropped.
  const handed = yield* observed.take;
  const instructionChanges = Option.isSome(handed)
    ? handed.value.filter((_, index) => isInstructionUnit(plans[index]?.unitId))
    : yield* observeProjectionPlans(plans.filter(({ unitId }) => isInstructionUnit(unitId)));
  const reconcilesAliases = instructionChanges.some((observation) => !observation.current);
  const accepted = yield* AcceptedResolutionWriter;
  // Rows join the enclosing accepted-resolution batch, or one opened here,
  // so they commit with the region and alias writes.
  yield* accepted.withBatch(
    Effect.gen(function* () {
      if (reconcilesAliases) yield* recordInstructionCopiesBeforeSourceWrite();
      yield* applyProjectionPlans(plans);
      // A native-only projection does not introduce instruction routing intent.
      // Repairing a previously missing alias belongs to explicit instruction sync.
      if (reconcilesAliases && aliases === "reconcile") {
        const posture = yield* ManagedOutputOverrides;
        yield* reconcileInstructionAliases({
          withdrawnSources: instructionChanges.flatMap((observation) =>
            (observation.nativeLocations ?? []).flatMap((unit) =>
              unit.address.kind === "region" && unit.state === "removed"
                ? [unit.address.path, ...unit.aliases]
                : [],
            ),
          ),
          replaceUnrecorded: posture.replaceUnrecorded === true,
          discardModified: posture.discardModified === true,
        });
      }
    }),
  );
  return projectionPlanExclusionWarnings(plans);
});

/** {@link applyObservedInstructionSurfacePlans} over plans observed fresh. */
export const applyInstructionSurfacePlans = <E, R>(
  plans: ReadonlyArray<ProjectionPlan<void, E, R>>,
  aliases?: "reconcile" | "deferred",
) => applyObservedInstructionSurfacePlans(unobservedProjectionPlans(plans), aliases);

/** What disabling instruction management removed. */
export interface DisabledInstructionManagement {
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly removed: ReadonlyArray<string>;
  readonly gitignore: string | undefined;
}

/**
 * Turn instruction-file management off: refuse on malformed `.gitignore`
 * region fences, remove the aliases the recorded configuration owns through
 * the deletion guard, drop the ignore region, withdraw every instruction row,
 * and record that the workspace no longer propagates instructions.
 */
export const disableInstructionManagement = Effect.fn("Instructions.disableManagement")(function* (
  args: {
    readonly config: ResolvedInstructionsConfig;
  } & InstructionOutputOverrides,
): Effect.fn.Return<
  DisabledInstructionManagement,
  WorkspaceSettingsReadFailure | WorkspaceSettingsMutationFailure | ReconcileFailure,
  ReconcileRequirements | SettingsReader | SettingsWriter | WorkspaceLocation
> {
  const location = yield* WorkspaceLocation;
  const settingsWriter = yield* SettingsWriter;
  yield* assertInstructionsGitignoreSafe(location.baseDir);
  const snapshot = yield* observeInstructions(args);
  const removals = yield* removeManagedInstructionTargets({ snapshot, dryRun: false });
  const gitignore = yield* removeInstructionsGitignore({
    workspaceRoot: location.baseDir,
    rows: snapshot.rows,
    dryRun: false,
    // Removing an alias writes to the observed workspace; only a disable that
    // removed none may decide the region removal from the observation.
    ...(removals.removed.length === 0 ? { observed: snapshot } : {}),
  });
  yield* stageInstructionRows([...removals.rowChanges, ...Option.toArray(gitignore.rowChange)]);
  yield* settingsWriter.setInstructionsConfig(false);
  return {
    removed: removals.removed,
    nativeLocations: syncResult({
      snapshot,
      removed: [...removals.removed, ...Option.toArray(gitignore.path)],
      written: [],
      retained: removals.retained,
      posture: yield* ManagedOutputOverrides,
    }).nativeLocations,
    gitignore: Option.getOrUndefined(gitignore.path),
  };
});
