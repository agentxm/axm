import type { PlanSources } from "@agentxm/workspace-kernel/planning";
import type { NativeEntryRemoval } from "@agentxm/workspace-kernel/locations";
/**
 * Instruction-file management: whether this workspace propagates one source
 * instruction file to the agents it configures, and the transition between
 * that choice and the files on disk.
 *
 * Three requests share one shape. Status reports what the workspace does
 * today without touching it. Enabling records the chosen source file and
 * reconciles every alias AXM owns to it — including removing the aliases a
 * previous choice owned, so changing the source filename never leaves the old
 * arrangement behind. Disabling removes the aliases AXM owns and records that
 * the workspace no longer propagates instructions.
 *
 * Every transition passes one readiness gate before it is planned: AXM
 * refuses to reconcile a target it cannot prove it owns, and refuses to edit
 * a `.gitignore` region it did not write. The gate is stated once here rather
 * than at each call site, because a caller that forgot it would silently
 * overwrite a person's file.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import type { NativeLocationOutcome } from "@agentxm/workspace-kernel/locations";
import type { NativeWriteAuthority } from "@agentxm/workspace-kernel/agent-adapters";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  KnowledgeManager,
  RuleManager,
  failureTag,
  type ExtensionKindFailure,
  type ManagerRequirements,
} from "@agentxm/workspace-kernel/materialization";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  OperationJournal,
  ResolvePlanInteraction,
  StepFailure,
  type JobStepArtifact,
  type JobStepResult,
  type OperationPresentation,
  type OperationResolution,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
  type PlanResolutionFailure,
} from "@agentxm/workspace-kernel/planning";
import {
  InstructionHealthSchema,
  applyProjectionPlans,
  disableInstructionManagement,
  instructionProjectionEffects,
  instructionProjectionRemovalEffects,
  instructionProjectionNativeLocations,
  instructionReadinessDetail,
  instructionReconciliationReadiness,
  instructionStateIsCurrent,
  InstructionMaintenanceFailed,
  observeInstructions,
  observeObservedPlans,
  reconcileInstructions,
  resolveInstructionsConfig,
  type InstructionProjectionEffect,
  type InstructionProjectionSnapshot,
  type ResolvedInstructionsConfig,
  type InstructionOutputOverrides,
  ProjectionOutputPosture,
} from "@agentxm/workspace-kernel/projection";
import {
  type WorkspaceOperations,
  runWorkspaceTransaction,
  prepareWorkspaceRead,
  workspaceQuery,
  AcceptedResolutionWriter,
  ConfiguredAgentOutcomesProvider,
  LockfileReader,
  SettingsReader,
  SettingsWriter,
  WorkspaceLocation,
  WorkspaceRecords,
  settingsDisplayPath,
  type InstructionsConfig,
  type WorkspaceStateReadFailure,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  FootprintRecorder,
  type WorkspaceTransactionScope,
} from "@agentxm/workspace-kernel/settlement";

import { workspaceChangeFailedToStepFailure, configurationRefused } from "../errors.js";

// -----------------------------------------------------------------------------
// Status
// -----------------------------------------------------------------------------

const InstructionStatusItemSchema = Schema.Struct({
  root: Schema.String,
  agentId: Schema.String,
  agentName: Schema.String,
  sourceFile: Schema.String,
  targetFile: Schema.String,
  mechanism: Schema.String,
  health: InstructionHealthSchema,
  ownership: Schema.String,
  observedForm: Schema.String,
  details: Schema.String,
  sizeWarning: Schema.optionalKey(Schema.String),
});

/** Every failure observing or planning instruction management can surface. */
type ManageInstructionsFailure =
  | OperationRefused
  | WorkspaceStateReadFailure
  | Effect.Error<ReturnType<typeof observeInstructions>>;

/** What the workspace does about instruction files right now. */
export const InstructionsStatusSchema = Schema.Struct({
  enabled: Schema.Boolean,
  sourceFileName: Schema.String,
  gitignoreAliases: Schema.Boolean,
  roots: Schema.Array(Schema.String),
  missingSources: Schema.Array(Schema.String),
  items: Schema.Array(InstructionStatusItemSchema),
  staleTargets: Schema.Array(InstructionStatusItemSchema),
});
export type InstructionsStatus = typeof InstructionsStatusSchema.Type;

const DISABLED_STATUS: InstructionsStatus = {
  enabled: false,
  sourceFileName: "AGENTS.md",
  gitignoreAliases: false,
  roots: [],
  missingSources: [],
  items: [],
  staleTargets: [],
};

/**
 * Report instruction-file management without changing it. A workspace that
 * does not manage instruction files reports that, rather than an empty
 * observation of a configuration it does not have. One read phase spans the
 * report, so the settings and lockfile are read once.
 */
const instructionsStatus = (): Effect.Effect<
  InstructionsStatus,
  Effect.Error<ReturnType<typeof observeInstructions>> | WorkspaceStateReadFailure,
  | WorkspaceOperations
  | SettingsReader
  | WorkspaceLocation
  | FileSystem.FileSystem
  | Path.Path
  | NativeEntryRemoval
  | LockfileReader
> =>
  Effect.gen(function* () {
    const settings = yield* SettingsReader;
    const configured = yield* settings.instructionsConfig;
    if (Option.isNone(configured) || configured.value === false) return DISABLED_STATUS;
    const snapshot = yield* observeInstructions({
      config: resolveInstructionsConfig(configured.value),
    });
    return snapshot.status;
  }).pipe(workspaceQuery);

// -----------------------------------------------------------------------------
// Requests and candidates
// -----------------------------------------------------------------------------

export type ManageInstructionsRequest =
  | {
      readonly action: "enable";
      /** The source-of-truth instruction file every alias points at. */
      readonly fileName: string;
      /** Keep the propagated alias files out of Git. */
      readonly gitignoreAliases: boolean;
    }
  | { readonly action: "disable" };

/**
 * A request the workspace already satisfies.
 *
 * @public Inferred types in this package name it in emitted declarations.
 */
export interface InstructionsUnchanged {
  readonly _tag: "Unchanged";
  readonly action: "enable" | "disable";
  readonly message: string;
}

/** The instruction transition a request settles into, before it is planned. */
interface InstructionTransition {
  readonly eligibleAgentIds: ReadonlyArray<string>;
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly _tag: "ManageInstructions";
  readonly action: "enable" | "disable";
  /** The configuration recorded once the change settles. */
  readonly config: ResolvedInstructionsConfig | false;
  /** The configuration whose aliases the transition removes first, if any. */
  readonly supersededConfig: Option.Option<ResolvedInstructionsConfig>;
  /** Every file the transition creates, updates, or removes. */
  readonly effects: ReadonlyArray<InstructionProjectionEffect>;
  /** Why the gate refuses, when the workspace is not safe to reconcile. */
  readonly blocked: Option.Option<string>;
  readonly scope: WorkspaceScope;
  /** Explicit whole-file overrides the transition applies; both default to `false`. */
  readonly overrides: InstructionOutputOverrides;
}

/**
 * A settled instruction transition and the execution candidate it plans.
 *
 * @public Inferred types in this package name it in emitted declarations.
 */
export interface ManageInstructionsCandidate extends InstructionTransition {
  readonly execution: ExecutionCandidate<ManageInstructionsRequirements>;
}

/**
 * The transition's artifact: the settings file that records the choice, plus
 * every instruction file the reconciliation touches, workspace-relative.
 */
const instructionArtifact = (args: {
  readonly scope: WorkspaceScope;
  readonly baseDir: string;
  readonly path: Path.Path;
  readonly effects: ReadonlyArray<InstructionProjectionEffect>;
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
}): JobStepArtifact => {
  const settings = settingsDisplayPath(args.scope);
  const byPath = new Map<
    string,
    { readonly path: string; readonly change: "created" | "updated" | "removed" }
  >();
  byPath.set(settings, { path: settings, change: "updated" });
  for (const effect of args.effects) {
    const relative = args.path.relative(args.baseDir, effect.path);
    byPath.set(relative, { path: relative, change: effect.change });
  }
  return {
    path: settings,
    nativeLocations: args.nativeLocations,
    scope: args.scope,
    change: "updated",
    targets: [...byPath.values()].sort((left, right) => left.path.localeCompare(right.path)),
  };
};

const rawConfigMatches = (
  observed: InstructionsConfig | false,
  desired: ResolvedInstructionsConfig,
): boolean => {
  if (observed === false) return false;
  const resolved = resolveInstructionsConfig(observed);
  return (
    resolved.fileName === desired.fileName && resolved.gitignoreAliases === desired.gitignoreAliases
  );
};

const reconciliationGate = (
  snapshot: InstructionProjectionSnapshot,
): Effect.Effect<
  Option.Option<string>,
  never,
  WorkspaceLocation | FileSystem.FileSystem | Path.Path | NativeEntryRemoval
> =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const failure = yield* instructionReconciliationReadiness({
      snapshot,
      workspaceRoot: location.baseDir,
    });
    return Option.map(failure, instructionReadinessDetail);
  });

/**
 * Settle an instruction-management request into the transition it makes.
 *
 * A request the workspace already satisfies is reported as unchanged rather
 * than planned: enabling the configuration that is already recorded, and
 * whose targets are already current, changes nothing.
 *
 * One read phase spans the whole settlement, so every settings and lockfile
 * query reads the documents captured at its start. The plan's execution
 * candidate still fingerprints them live, and applying it re-checks that
 * fingerprint under the transition lock.
 */
const prepareManageInstructions = (
  request: ManageInstructionsRequest,
): Effect.Effect<
  ManageInstructionsCandidate | InstructionsUnchanged,
  ManageInstructionsFailure | Effect.Error<ReturnType<typeof planTransition>>,
  | SettingsReader
  | WorkspaceLocation
  | FileSystem.FileSystem
  | Path.Path
  | RuleManager
  | ManagerRequirements
  | LockfileReader
  | Effect.Services<ReturnType<typeof planTransition>>
> =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const path = yield* Path.Path;
    const recorded = yield* settings.instructionsConfig;
    const posture = yield* ProjectionOutputPosture;
    const overrides: InstructionOutputOverrides = {
      replaceUnrecorded: posture.replaceUnrecorded === true,
      discardModified: posture.discardModified === true,
    };

    if (request.action === "disable") {
      if (Option.isNone(recorded) || recorded.value === false) {
        const settled: InstructionsUnchanged = {
          _tag: "Unchanged",
          action: "disable",
          message: "Instruction-file management is already disabled.",
        };
        return settled;
      }
      const config = resolveInstructionsConfig(recorded.value);
      const snapshot = yield* observeInstructions({ config, ...overrides });
      const disableTransition: InstructionTransition = {
        _tag: "ManageInstructions",
        action: "disable",
        eligibleAgentIds: [],
        nativeLocations: instructionProjectionNativeLocations(snapshot, "remove"),
        config: false,
        supersededConfig: Option.some(config),
        effects: instructionProjectionRemovalEffects(snapshot),
        blocked: yield* reconciliationGate(snapshot),
        scope: location.scope,
        overrides,
      };
      return yield* planTransition(disableTransition);
    }

    const desired = resolveInstructionsConfig({
      fileName: request.fileName,
      gitignoreAliases: request.gitignoreAliases,
    });
    const previous =
      Option.isSome(recorded) && recorded.value !== false
        ? Option.some(resolveInstructionsConfig(recorded.value))
        : Option.none<ResolvedInstructionsConfig>();
    const configChanged =
      Option.isSome(previous) &&
      (previous.value.fileName !== desired.fileName ||
        previous.value.gitignoreAliases !== desired.gitignoreAliases);
    const observed = yield* observeInstructions({ config: desired, ...overrides });

    if (
      Option.isSome(recorded) &&
      rawConfigMatches(recorded.value, desired) &&
      instructionStateIsCurrent(observed)
    ) {
      const settled: InstructionsUnchanged = {
        _tag: "Unchanged",
        action: "enable",
        message: "Instruction-file management is already enabled.",
      };
      return settled;
    }

    // A changed configuration is preflighted against the aliases the previous
    // configuration owns, because those are the files the transition removes.
    // Nothing writes between the two observations, so the preflight reuses the
    // symlink capability the desired observation just probed.
    const superseded = configChanged ? previous : Option.none<ResolvedInstructionsConfig>();
    const preflight = Option.isSome(superseded)
      ? yield* observeInstructions({
          config: superseded.value,
          symlinkSupported: observed.symlinkSupported,
          ...overrides,
        })
      : observed;
    const ruleManager = yield* RuleManager;
    const ruleEffects = (yield* ruleManager
      .observedProjectionPlans(undefined, observeObservedPlans)
      .pipe(
        Effect.mapError((cause) =>
          configurationRefused({
            category: "internal",
            detail: "Rule projections could not be observed before reconciling instructions",
            cause,
          }),
        ),
      ))
      .filter((observation) => !observation.current)
      .map((observation) => ({
        path: path.resolve(location.baseDir, observation.path.split("#", 1)[0] ?? observation.path),
        change: "updated" as const,
      }));

    const enableTransition: InstructionTransition = {
      _tag: "ManageInstructions",
      action: "enable",
      eligibleAgentIds: Option.isNone(recorded) ? yield* settings.configuredAgents : [],
      nativeLocations: instructionProjectionNativeLocations(observed, "reconcile"),
      config: desired,
      supersededConfig: superseded,
      effects: [
        ...(Option.isSome(superseded) ? instructionProjectionRemovalEffects(preflight) : []),
        ...ruleEffects,
        ...instructionProjectionEffects(observed),
      ],
      blocked: yield* reconciliationGate(preflight),
      scope: location.scope,
      overrides,
    };
    return yield* planTransition(enableTransition);
  }).pipe(prepareWorkspaceRead("observations"));

// -----------------------------------------------------------------------------
// previewOrApply
// -----------------------------------------------------------------------------

const PRESENTATION = {
  enable: {
    name: "Enable instruction-file management",
    verb: { imperative: "enable", past: "Enabled", gerund: "Enabling" },
    applied: "Enabled and reconciled instruction-file management",
  },
  disable: {
    name: "Disable instruction-file management",
    verb: { imperative: "disable", past: "Disabled", gerund: "Disabling" },
    applied: "Disabled instruction-file management and removed owned aliases",
  },
} as const satisfies Record<
  "enable" | "disable",
  { readonly name: string; readonly verb: OperationPresentation["verb"]; readonly applied: string }
>;

/** Every service the instruction transition and its plan resolution need. */
export type ManageInstructionsRequirements =
  | AcceptedResolutionWriter
  | KnowledgeManager
  | NativeWriteAuthority
  | NativeEntryRemoval
  | ConfiguredAgentOutcomesProvider
  | FileSystem.FileSystem
  | FootprintRecorder
  | OperationJournal
  | Path.Path
  | ResolvePlanInteraction
  | ManagerRequirements
  | RuleManager
  | SettingsReader
  | SettingsWriter
  | WorkspaceLocation
  | WorkspaceRecords
  | WorkspaceOperations
  | WorkspaceTransactionScope;

/** Record the choice and apply rule regions; a superseded configuration's aliases are already removed. */
const transitionEffect = (config: ResolvedInstructionsConfig) =>
  Effect.gen(function* () {
    const settingsWriter = yield* SettingsWriter;
    const ruleManager = yield* RuleManager;
    yield* settingsWriter.setInstructionsConfig({
      fileName: config.fileName,
      gitignoreAliases: config.gitignoreAliases,
    });
    const plans = yield* workspaceQuery(ruleManager.projectionPlans());
    yield* applyProjectionPlans(plans);
  });

/**
 * Serialize whatever the recorded transition failed with. The refusals this
 * feature and the projection decide keep their own sentence and category;
 * anything the kernel could not complete is an internal step failure that
 * carries its cause, so the resolution still reports why.
 */
const transitionFailureToStepFailure = (
  failure: { readonly _tag: string } | ExtensionKindFailure,
): StepFailure => {
  if (failure instanceof StepFailure) return failure;
  if (failure instanceof OperationRefused) {
    return workspaceChangeFailedToStepFailure(failure);
  }
  if (failure instanceof InstructionMaintenanceFailed) {
    return new StepFailure({
      category: failure.category,
      detail: failure.detail,
      ...(failure.problem === undefined ? {} : { problem: failure.problem }),
      ...(failure.suggestions === undefined ? {} : { suggestions: failure.suggestions }),
      ...(failure.cause === undefined ? {} : { cause: failure.cause }),
    });
  }
  return new StepFailure({
    category: "internal",
    detail: `Instruction reconciliation could not complete (${failureTag(failure)})`,
    cause: failure,
  });
};

const transitionStep = (
  candidate: InstructionTransition,
  artifact: JobStepArtifact,
): PlannedJobStep<ManageInstructionsRequirements> => {
  const presentation = PRESENTATION[candidate.action];
  if (Option.isSome(candidate.blocked)) {
    return {
      label: presentation.name,
      readiness: "error",
      errorMessage: candidate.blocked.value,
    };
  }
  const transition: Effect.Effect<
    ReadonlyArray<NativeLocationOutcome>,
    StepFailure,
    ManageInstructionsRequirements
  > = candidate.action === "disable"
    ? Effect.gen(function* () {
        const config = Option.getOrUndefined(candidate.supersededConfig);
        if (config === undefined) {
          return yield* configurationRefused({
            category: "internal",
            detail: "Instruction management has no recorded configuration to disable",
          });
        }
        return (yield* disableInstructionManagement({ config, ...candidate.overrides }))
          .nativeLocations;
      }).pipe(Effect.mapError(transitionFailureToStepFailure))
    : Effect.gen(function* () {
        const config = candidate.config;
        if (config === false) {
          return yield* configurationRefused({
            category: "internal",
            detail: "Enabling instruction management has no configuration to record",
          });
        }
        const location = yield* WorkspaceLocation;
        const settings = yield* SettingsReader;
        const result = yield* reconcileInstructions({
          workspaceRoot: location.baseDir,
          scope: location.scope,
          nativeDirectoryInputs: location.nativeDirectoryInputs,
          eligibleAgentIds: candidate.eligibleAgentIds,
          ...candidate.overrides,
          configuredAgents: yield* settings.configuredAgents,
          config,
          ...(Option.isSome(candidate.supersededConfig)
            ? { supersededConfig: candidate.supersededConfig.value }
            : {}),
          transition: transitionEffect(config),
        });
        return result.nativeLocations;
      }).pipe(Effect.mapError(transitionFailureToStepFailure));
  return {
    label: presentation.name,
    readiness: "ready",
    artifact,
    run: runWorkspaceTransaction({
      // Instruction rows the transition stages commit with the recorded choice.
      transition: Effect.flatMap(AcceptedResolutionWriter, (accepted) =>
        accepted.withBatch(transition),
      ).pipe(Effect.mapError(transitionFailureToStepFailure)),
      validate: () => Effect.void,
    }).pipe(
      Effect.mapError(workspaceChangeFailedToStepFailure),
      Effect.map(
        (nativeLocations) =>
          ({
            result: "success",
            message: presentation.applied,
            artifact: { ...artifact, nativeLocations },
          }) satisfies JobStepResult,
      ),
    ),
  };
};

/**
 * Plan a settled instruction transition. The whole transition, removing
 * superseded aliases, recording the choice, and reconciling every target,
 * runs inside one workspace transaction, so a reconciliation that cannot
 * complete never leaves the choice recorded.
 */
const planTransition = (transition: InstructionTransition) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const path = yield* Path.Path;
    const artifact = instructionArtifact({
      scope: transition.scope,
      baseDir: location.baseDir,
      path,
      effects: transition.effects,
      nativeLocations: transition.nativeLocations,
    });
    const plan: Plan<ManageInstructionsRequirements> = {
      _tag: "Plan",
      name: PRESENTATION[transition.action].name,
      description: Option.some(
        transition.action === "disable"
          ? "Turn off instruction-file propagation"
          : `Use ${transition.config === false ? "AGENTS.md" : transition.config.fileName} as the source instruction file`,
      ),
      presentation: {
        verb: PRESENTATION[transition.action].verb,
        subject: { singular: "instruction file", plural: "instruction files" },
      },
      jobs: [{ concurrency: 1, steps: [transitionStep(transition, artifact)] }],
    };
    const execution = yield* prepareExecutionCandidate(plan);
    return { ...transition, execution } satisfies ManageInstructionsCandidate;
  });

/** Preview or apply the transition a request settled and planned. */
const previewOrApplyManageInstructions = (
  candidate: ManageInstructionsCandidate,
  execution: PlanExecution,
): Effect.Effect<
  OperationResolution<void>,
  PlanResolutionFailure,
  ManageInstructionsRequirements | PlanSources
> => resolveExecutionCandidate(candidate.execution, execution);

/**
 * Read instruction status or plan a change to instruction propagation. Resolve the prepared
 * candidate to preview or apply it. Unsupported workspace settings and unsafe targets fail
 * the operation.
 *
 * @example
 * ```ts
 * import { ManageInstructions } from "@agentxm/workspace-features/configuration"
 * const status = ManageInstructions.status()
 * ```
 */
export const ManageInstructions = {
  status: instructionsStatus,
  prepare: prepareManageInstructions,
  previewOrApply: previewOrApplyManageInstructions,
} as const;
