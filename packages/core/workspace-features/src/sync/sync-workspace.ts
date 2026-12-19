import { warningText } from "@agentxm/workspace-kernel/operations";
import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import type { PlanSources } from "@agentxm/workspace-kernel/planning";
/**
 * Reconciling the workspace with what its settings and lockfile declare.
 *
 * Sync is the one command that changes nothing about intent: it reads the
 * desired extension graph, compares it with what is actually materialized,
 * and makes the second match the first. That is why it confirms nothing in
 * advance — every step it plans is work the operator already asked for by
 * declaring the extension — and why a plan carrying a confirmable condition
 * stops rather than applying: such a condition means the sweep was about to
 * do something the declaration did not imply.
 *
 * A selection narrows the sweep to one extension, one type, or one Pack's
 * members. Shared outputs still use complete contributor sets; retirement and
 * native cleanup are bounded to the selection. Incomplete graph evidence never
 * authorizes a workspace-wide sweep.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as crypto from "node:crypto";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  parseExtensionFqnParts,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import type {
  HookManager,
  PackManager,
  McpConnectionInstallRequirements,
  McpConnectionManager,
  KnowledgeManager,
  RuleManager,
  SkillManager,
  SubagentManager,
} from "@agentxm/workspace-kernel/materialization";
import {
  observeUnit,
  OperationJournal,
  ResolvePlanInteraction,
  type OperationResult,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
} from "@agentxm/workspace-kernel/operations";
import {
  isExecutionCandidateFresh,
  captureExecutionMaterials,
  type ExecutionMaterials,
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
  type PlanResolutionFailure,
} from "@agentxm/workspace-kernel/planning";
import {
  WorkspaceInvariantFacts,
  type ExpectedProjectionNames,
  type ManagedOutputFact,
} from "@agentxm/workspace-kernel/projection";
import {
  AgentOutputStatusProvider,
  DesiredStateReader,
  desiredStateIdentity,
  LockfileReader,
  WorkspaceLocation,
  WorkspaceRecords,
  prepareWorkspaceRead,
  verifyWorkspaceRead,
  type WorkspaceOperations,
  type DesiredStateGraph,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  makeConfiguredReleaseAgePolicy,
  type ReleaseAgePosture,
} from "@agentxm/workspace-kernel/resolution";
import type { FootprintRecorder } from "@agentxm/workspace-kernel/settlement";

import {
  collectUnreachableRetirement,
  StepFailureConversion,
  type SyncPolicyFailure,
  collectMaterializeSteps,
  type CollectedMaterializeSteps,
  type ConfiguredEntryResolutionRequirements,
  type SyncSelection,
  type StepFailureConversionService,
  selectedDesiredNodes,
  collectCleanupPlan,
  collectCleanupStep,
  collectHooksStep,
  collectInstructionPlan,
  collectInstructionStep,
  collectKnowledgeStep,
  makeSyncPlan,
  SYNC_PLAN_DESCRIPTION,
  SYNC_PLAN_NAME,
  type SyncStepRequirements,
  syncRefused,
} from "@agentxm/workspace-kernel/reconciliation";
import { collectConfiguredPackRecovery } from "./configured-pack-recovery.js";

/** Everything a sync plan's steps need when they run. */
type SyncWorkspaceRequirements =
  | WorkspaceOperations
  | AgentOutputStatusProvider
  | ConfiguredEntryResolutionRequirements
  | ReleaseAgePosture
  | FootprintRecorder
  | HookManager
  | PackManager
  | LockfileReader
  | KnowledgeManager
  | McpConnectionManager
  | McpConnectionInstallRequirements
  | RuleManager
  | SkillManager
  | SubagentManager
  | StepFailureConversion
  | OperationJournal
  | ResolvePlanInteraction
  | SyncStepRequirements
  | WorkspaceRecords
  | DesiredStateReader
  | WorkspaceLocation
  | WorkspaceInvariantFacts;

type SyncPlanStep = PlannedJobStep<SyncWorkspaceRequirements>;

/** Reconcile the workspace, or the part of it the selection names. */
export interface SyncWorkspaceRequest {
  /** One extension or Pack, by fully-qualified identifier. */
  readonly target: Option.Option<string>;
  readonly types: ReadonlyArray<Exclude<ExtensionType, "pack">>;
}

/** The workspace already matches what it declares. */
interface WorkspaceAlreadyReconciled {
  readonly _tag: "AlreadyReconciled";
  readonly message: string;
  readonly planName: string;
  readonly planDescription: string;
}

/** A settled reconciliation: every step it will take, in the order it takes them. */
export interface SyncWorkspaceCandidate {
  readonly _tag: "SyncWorkspace";
  readonly execution: ExecutionCandidate<SyncWorkspaceRequirements>;
  readonly plan: Plan<SyncWorkspaceRequirements>;
  readonly inputs: SyncObservedInputs;
}

interface SyncObservedInputs {
  readonly preflightMaterial: ExecutionMaterials;
  readonly graph: string;
  readonly inventories: CollectedMaterializeSteps["inventoryObservations"];
  readonly managedOutputFacts: ReadonlyArray<ManagedOutputFact>;
  /** Revalidation observes exactly the projection scope captured during planning. */
  readonly projectionSubjects?: ReadonlyArray<{
    readonly type: ExtensionType;
    readonly name: string;
  }>;
}

/** Every failure settling a reconciliation can surface. */
type SyncWorkspaceFailure = SyncPolicyFailure;

const scopeLabelFor = (selection: SyncSelection): string =>
  Option.isSome(selection.target)
    ? selection.target.value
    : selection.types.length > 0
      ? `types ${selection.types.join(", ")}`
      : "workspace";

/** Both the unlocked confirmation and transaction admission supply their own fresh readers. */
const observationsStillCurrent = (inputs: SyncObservedInputs) =>
  Effect.gen(function* () {
    const graph = yield* DesiredStateReader.graph;
    if ((yield* desiredStateIdentity(graph)) !== inputs.graph) return false;
    const managedOutputFacts = yield* WorkspaceInvariantFacts.managedOutputFactsForGraph(
      graph,
      inputs.projectionSubjects,
    );
    if (JSON.stringify(managedOutputFacts) !== JSON.stringify(inputs.managedOutputFacts))
      return false;
    const records = yield* WorkspaceRecords;
    for (const item of inputs.inventories) {
      const current = yield* records.getExtensionInventory(item.type, {
        ...item.options,
        details: true,
      });
      if (JSON.stringify(current) !== JSON.stringify(item.inventory)) return false;
    }
    return true;
  }).pipe(Effect.catch(() => Effect.succeed(false)));

/**
 * Whether a narrowed sweep touches one of the shared aggregate units. A
 * selection that names a Pack touches all of them, because a Pack can
 * contribute any member type.
 */
const selectionTouches = (
  selection: SyncSelection,
  unitType: "rule" | "hook" | "knowledge",
): boolean => {
  if (selection.subjects !== undefined)
    return selection.subjects.some((subject) => subject.type === unitType);
  if (Option.isNone(selection.target) && selection.types.length === 0) return true;
  if (selection.types.includes(unitType)) return true;
  if (Option.isSome(selection.target)) {
    const parsedType = parseExtensionFqnParts(selection.target.value)?.type;
    return parsedType === unitType || parsedType === "pack";
  }
  return false;
};

const selectionIncludesInstructions = (selection: SyncSelection) =>
  selectionTouches(selection, "rule") ||
  selectionTouches(selection, "hook") ||
  selectionTouches(selection, "knowledge");

/**
 * Plan the cleanup of the outputs only the departing agents reached, against
 * the membership the workspace holds once they leave; the configuration
 * feature applies it inside the membership closure, so a cleanup that cannot
 * complete leaves the agent configured.
 */
const planAgentWithdrawal = (args: {
  readonly expectedNames: ExpectedProjectionNames;
  readonly desiredAgentIds: ReadonlySet<string>;
  readonly configuredAgents: ReadonlyArray<string>;
}): Effect.Effect<
  { readonly steps: ReadonlyArray<PlannedJobStep<SyncStepRequirements>> },
  | Effect.Error<ReturnType<typeof collectCleanupStep>>
  | Effect.Error<ReturnType<typeof collectInstructionStep>>,
  | StepFailureConversion
  | WorkspaceOperations
  | Effect.Services<ReturnType<typeof collectCleanupStep>>
  | Effect.Services<ReturnType<typeof collectInstructionStep>>
> =>
  prepareWorkspaceRead(
    Effect.gen(function* () {
      const cleanup = yield* collectCleanupStep({
        expectedNames: args.expectedNames,
        desiredAgentIds: args.desiredAgentIds,
        adapter: yield* StepFailureConversion,
      });
      const instructions = yield* collectInstructionStep({
        configuredAgents: args.configuredAgents,
        managedOutputFacts: [],
        touchesRule: false,
        adapter: yield* StepFailureConversion,
      });
      return { steps: [...Option.toArray(cleanup), ...Option.toArray(instructions)] };
    }),
    "observations",
  );

/**
 * Plan the materialization half of a sweep on its own.
 *
 * Configuring a coding agent materializes every installed extension for the
 * resulting membership, so the configuration use case applies these steps
 * inside its own membership closure. The steps are planned against the
 * membership that closure is about to record, not the one on disk.
 */
const planWorkspaceMaterialization = (args: {
  readonly selection?: SyncSelection;
  /** Desired agent set for membership preflight before settings are committed. */
  readonly configuredAgents?: ReadonlyArray<string>;
  readonly newlyConfiguredAgentIds?: ReadonlyArray<string>;
}): Effect.Effect<
  Omit<CollectedMaterializeSteps, "inventoryObservations">,
  SyncWorkspaceFailure,
  SyncWorkspaceRequirements
> =>
  prepareWorkspaceRead(
    Effect.gen(function* () {
      const conversion = yield* StepFailureConversion;
      // The committed workspace's current evaluation is both what this plans and
      // what step collection compares the plan with.
      const evaluation = yield* DesiredStateReader.evaluation;
      const graph = evaluation.graph;
      const { inventoryObservations: _unobserved, ...materialization } =
        yield* collectMaterializeSteps({
          releaseAgeEvaluation: yield* makeConfiguredReleaseAgePolicy(),
          currentEvaluation: evaluation,
          ...(args.selection === undefined ? {} : { selection: args.selection }),
          ...(args.configuredAgents === undefined
            ? {}
            : { configuredAgents: args.configuredAgents }),
          // The membership closure applies only the steps; it never rechecks inventories.
          inventories: "presence",
          adapter: conversion,
        });
      if (args.newlyConfiguredAgentIds === undefined || args.newlyConfiguredAgentIds.length === 0)
        return materialization;
      const managedOutputFacts = yield* WorkspaceInvariantFacts.managedOutputFactsForGraph(graph);
      const instructions = yield* collectInstructionStep({
        proposedRefs: materialization.steps.flatMap((step) => step.exposureRefs ?? []),
        ...(args.configuredAgents === undefined ? {} : { configuredAgents: args.configuredAgents }),
        newlyConfiguredAgentIds: args.newlyConfiguredAgentIds,
        managedOutputFacts: managedOutputFacts.filter(
          ({ subject }) => subject.unitId === "rule:instructions-region",
        ),
        knowledgeFacts: managedOutputFacts.filter(
          ({ subject }) => subject.unitId === "knowledge:discovery-region",
        ),
        touchesRule: false,
        adapter: conversion,
      });
      return {
        ...materialization,
        steps: [...Option.toArray(instructions), ...materialization.steps],
      };
    }),
    "observations",
  );

/**
 * Settle a reconciliation request into the plan it will run.
 *
 * A workspace that already matches its declaration settles as
 * `AlreadyReconciled` rather than as an empty plan: a sweep that would change
 * nothing is a fact worth reporting, not an operation worth resolving. The
 * lockfile is the exception — a lockfile needing recovery is planned work even
 * when nothing else diverged.
 */
const collectSupplementalSyncSteps = (args: {
  readonly graph: DesiredStateGraph;
  readonly planningGraph: DesiredStateGraph;
  readonly selection: SyncSelection;
  readonly subjects?: ReadonlyArray<{ readonly type: ExtensionType; readonly name: string }>;
  readonly collected: CollectedMaterializeSteps;
  readonly conversion: StepFailureConversionService;
}) =>
  Effect.gen(function* () {
    const { graph, planningGraph, selection, subjects, collected, conversion } = args;
    const managedOutputFacts = yield* WorkspaceInvariantFacts.managedOutputFactsForGraph(
      graph,
      subjects,
    );
    const hookManagedOutputFacts = managedOutputFacts.filter(({ subject }) =>
      subject.unitId.startsWith("hook:"),
    );
    const ruleManagedOutputFacts = managedOutputFacts.filter(
      ({ subject }) => subject.unitId === "rule:instructions-region",
    );
    const knowledgeManagedOutputFacts = managedOutputFacts.filter(
      ({ subject }) => subject.unitId === "knowledge:discovery-region",
    );
    // The workspace-wide sweeps read the whole graph, so a scoped run and
    // an incomplete graph both leave them out rather than deciding from a
    // partial view.
    const knowledgeStep: Option.Option<SyncPlanStep> =
      !selectionTouches(selection, "knowledge") || !collected.cleanupSafe
        ? Option.none()
        : yield* collectKnowledgeStep({
            proposedRefs: collected.steps.flatMap((step) => step.exposureRefs ?? []),
            nativeProjection: collected.knowledgeProjection,
            adapter: conversion,
            deferPreview: collected.knowledgeMayChange,
            ...(collected.preparedKnowledgePlans === undefined
              ? {}
              : { prepared: collected.preparedKnowledgePlans }),
            facts: knowledgeManagedOutputFacts,
          });
    const hooksStep: Option.Option<SyncPlanStep> = selectionTouches(selection, "hook")
      ? yield* collectHooksStep({
          proposedRefs: collected.steps.flatMap((step) => step.exposureRefs ?? []),
          facts: hookManagedOutputFacts,
          adapter: conversion,
          ...(collected.preparedHookProjection === undefined
            ? {}
            : { prepared: collected.preparedHookProjection }),
        })
      : Option.none();
    // A subject-bounded cleanup acts on the selected subjects' own known
    // state; the whole-workspace sweep waits for every route to resolve.
    const { step: cleanupStep, retained } =
      !collected.cleanupSafe && subjects === undefined
        ? { step: Option.none<SyncPlanStep>(), retained: [] }
        : yield* collectCleanupPlan({
            syncWrites: [...collected.steps, ...Option.toArray(hooksStep)].flatMap((step) =>
              step.readiness === "ready" ? (step.artifact?.nativeLocations ?? []) : [],
            ),
            ...(subjects === undefined ? {} : { subjects }),
            expectedNames: collected.expectedNames,
            adapter: conversion,
          });
    const { step: instructionStep, warnings: instructionWarnings } = selectionIncludesInstructions(
      selection,
    )
      ? yield* collectInstructionPlan({
          proposedRefs: collected.steps.flatMap((step) => step.exposureRefs ?? []),
          nativeProjection: collected.ruleProjection,
          ...(collected.preparedRulePlans === undefined
            ? {}
            : { prepared: collected.preparedRulePlans }),
          managedOutputFacts: ruleManagedOutputFacts,
          knowledgeFacts: knowledgeManagedOutputFacts,
          precedingNativeLocations: [
            ...Option.toArray(knowledgeStep),
            ...Option.toArray(hooksStep),
          ].flatMap((step) =>
            step.readiness === "ready" ? (step.artifact?.nativeLocations ?? []) : [],
          ),
          touchesRule: selectionTouches(selection, "rule"),
          adapter: conversion,
        })
      : { step: Option.none<SyncPlanStep>(), warnings: [] };
    const retirementStep: Option.Option<SyncPlanStep> = !collected.cleanupSafe
      ? Option.none()
      : yield* collectUnreachableRetirement(
          conversion,
          subjects === undefined ? undefined : { resultingGraph: planningGraph, subjects },
          planningGraph,
        ).pipe(
          Effect.catch((failure) =>
            Effect.succeed(
              Option.some({
                readiness: "error" as const,
                key: "maintenance:retirement",
                label: "Retire unreachable acquired state",
                errorMessage: conversion.toStepFailure(failure).detail,
              }),
            ),
          ),
        );
    return {
      managedOutputFacts,
      knowledgeStep,
      hooksStep,
      cleanupStep,
      retained,
      instructionStep,
      instructionWarnings,
      retirementStep,
    };
  });

const targetFailure = (target: Option.Option<string>) => {
  if (Option.isNone(target) || parseExtensionFqnParts(target.value) !== undefined) return undefined;
  return syncRefused({
    category: "validation",
    detail: `Invalid sync target ${target.value}; expected @owner/type/name.`,
    suggestions: [
      {
        description: "Find the extension's fully qualified name",
        invocation: { command: ["list"], arguments: [] },
      },
    ],
  });
};

const prepareSyncWorkspace = (
  request: SyncWorkspaceRequest,
): Effect.Effect<
  SyncWorkspaceCandidate | WorkspaceAlreadyReconciled,
  SyncWorkspaceFailure | PlanResolutionFailure,
  SyncWorkspaceRequirements
> =>
  Effect.gen(function* () {
    const failure = targetFailure(request.target);
    if (failure !== undefined) return yield* failure;
    const location = yield* WorkspaceLocation;
    const conversion = yield* StepFailureConversion;
    const selection: SyncSelection = { target: request.target, types: [...new Set(request.types)] };
    const scoped = Option.isSome(request.target) || request.types.length > 0;
    const scopeLabel = scopeLabelFor(selection);
    const planName = scoped ? `Sync ${scopeLabel}` : SYNC_PLAN_NAME;
    const planDescription = scoped
      ? `Sync workspace files for ${scopeLabel}`
      : SYNC_PLAN_DESCRIPTION;
    // The words every command uses for an operation with nothing to do.
    const upToDateMessage = scoped ? `Nothing to sync for ${scopeLabel}` : "Nothing to sync";

    const preflight = yield* observeUnit(
      { id: "sync-preflight", label: `${scopeLabel} sync plan` },
      prepareWorkspaceRead(
        Effect.gen(function* () {
          const desiredState = yield* DesiredStateReader;
          const evaluation = yield* desiredState.evaluate();
          const lockfile = yield* LockfileReader;
          const graph = evaluation.graph;
          // The materials this plan rests on: every document the evaluation
          // read or found absent, fingerprinted so a change refuses the
          // candidate rather than letting a different plan run under its name.
          const evaluatedPaths = evaluation.inputs.readSet.map(({ path }) => path);
          const preflightMaterial = yield* captureExecutionMaterials(
            { name: planName, materialPaths: evaluatedPaths },
            location,
          );
          // A single cutoff governs both recovery and the rest of this sync.
          const releaseAgeEvaluation = yield* makeConfiguredReleaseAgePolicy();
          const packRecovery = yield* collectConfiguredPackRecovery({
            releaseAgeEvaluation,
            selection,
            adapter: conversion,
            graph,
          });
          const planningGraph = packRecovery?.graph ?? graph;
          const collected = yield* collectMaterializeSteps({
            releaseAgeEvaluation,
            selection,
            desiredState: graph,
            ...(packRecovery === undefined ? {} : { packRecovery }),
            adapter: conversion,
          });
          const selected = scoped ? selectedDesiredNodes(graph, selection) : [];
          const selectedAccepted = (yield* Effect.forEach(selection.types, (type) =>
            lockfile
              .entries(type)
              .pipe(
                Effect.map((entries) =>
                  Object.values(entries).map((entry) => ({ type, name: entry.identity.name })),
                ),
              ),
          )).flat();
          const subjects = scoped ? [...selected, ...selectedAccepted] : undefined;
          const {
            managedOutputFacts,
            knowledgeStep,
            hooksStep,
            cleanupStep,
            retained,
            instructionStep,
            instructionWarnings,
            retirementStep,
          } = yield* collectSupplementalSyncSteps({
            graph,
            planningGraph,
            selection,
            collected,
            conversion,
            ...(subjects === undefined ? {} : { subjects }),
          });
          const inputs: SyncObservedInputs = {
            preflightMaterial,
            graph: yield* desiredStateIdentity(graph),
            managedOutputFacts,
            ...(subjects === undefined ? {} : { projectionSubjects: subjects }),
            inventories: collected.inventoryObservations,
          };
          const materializeSteps: ReadonlyArray<SyncPlanStep> = collected.steps;
          const stepCount =
            materializeSteps.length +
            Option.toArray(knowledgeStep).length +
            Option.toArray(hooksStep).length +
            Option.toArray(cleanupStep).length +
            Option.toArray(instructionStep).length +
            Option.toArray(retirementStep).length;
          if (stepCount === 0 && (yield* lockfile.state) === "ok") {
            return {
              inputs,
              result: {
                _tag: "AlreadyReconciled",
                message: [upToDateMessage, ...instructionWarnings].join("\n"),
                planName,
                planDescription,
              } satisfies WorkspaceAlreadyReconciled,
            };
          }

          const assembled = yield* makeSyncPlan({
            graph: planningGraph,
            scope: location.scope,
            adapter: conversion,
            materializeSteps,
            knowledgeStep,
            hooksStep,
            cleanupStep,
            retained,
            instructionStep,
            ...(Option.isSome(retirementStep) ? { retirementStep: retirementStep.value } : {}),
            releaseAge: collected.releaseAge,
            name: planName,
            description: planDescription,
          });
          // The evaluated documents are the plan's materials too, so the candidate
          // that apply revalidates under the lock covers them.
          const plan: Plan<SyncWorkspaceRequirements> = {
            ...assembled,
            materialPaths: evaluatedPaths,
          };
          const observedInputFingerprint = yield* Effect.gen(function* () {
            const input = JSON.stringify({
              ...inputs,
              preflightMaterial: inputs.preflightMaterial.materialFingerprint,
            });
            const digest = yield* Effect.sync(() =>
              crypto.createHash("sha256").update(input).digest("hex"),
            );
            yield* annotateWork({
              "axm.work.count": 1,
              "axm.work.bytes": Buffer.byteLength(input),
            });
            return digest;
          }).pipe(withWork("axm.hash.sync-observations"));
          const execution = yield* prepareExecutionCandidate(plan, { observedInputFingerprint });
          return {
            inputs,
            result: {
              _tag: "SyncWorkspace",
              plan,
              execution,
              inputs,
            } satisfies SyncWorkspaceCandidate,
          };
        }),
        "observations",
      ),
    );

    const { inputs, result } = preflight;
    const current = yield* verifyWorkspaceRead(
      Effect.gen(function* () {
        if (
          !(yield* isExecutionCandidateFresh(inputs.preflightMaterial).pipe(
            Effect.orElseSucceed(() => false),
          ))
        )
          return false;
        return yield* observationsStillCurrent(inputs);
      }).pipe(
        Effect.withSpan("SyncWorkspace.verifyPreflight", {
          attributes: {
            "axm.candidate.material-inputs": inputs.preflightMaterial.materialFingerprint,
          },
        }),
      ),
    );
    if (!current)
      return yield* syncRefused({
        category: "conflict",
        detail: "Workspace observations changed during sync planning; retry the command",
      });
    return result;
  }).pipe(Effect.withSpan("SyncWorkspace.prepare"));

/**
 * Preview or apply a settled reconciliation. Sync confirms nothing in
 * advance, so the execution the caller supplies carries no interactive
 * approval; a plan that turns out to need one stops before mutating.
 */
const previewOrApplySyncWorkspace = (
  candidate: SyncWorkspaceCandidate,
  execution: PlanExecution,
): Effect.Effect<
  OperationResult<void>,
  PlanResolutionFailure,
  SyncWorkspaceRequirements | PlanSources
> =>
  resolveExecutionCandidate(candidate.execution, execution, {
    additionalFreshness: () => observationsStillCurrent(candidate.inputs),
    additionalFreshnessMaterialPaths: candidate.inputs.preflightMaterial.materialPaths,
  }).pipe(Effect.withSpan("SyncWorkspace.previewOrApply"));

/**
 * Prepare reconciliation for the selected types and optional target. A converged workspace
 * returns `AlreadyReconciled`. Resolve only a candidate. Invalid targets or changes observed
 * while planning can fail preparation.
 *
 * Use `planMaterialization` or `planAgentWithdrawal` to compose projection steps into a
 * membership change.
 *
 * @example
 * ```ts
 * import { SyncWorkspace } from "@agentxm/workspace-features/sync"
 * import * as Option from "effect/Option"
 * const plan = SyncWorkspace.prepare({ target: Option.none(), types: ["skill"] })
 * ```
 */
export const SyncWorkspace = {
  /** Local materialization evidence only; this does not resolve or apply a sync candidate. */
  assessLocalMaterialization: (selection: SyncSelection) =>
    prepareWorkspaceRead(
      Effect.gen(function* () {
        const adapter = yield* StepFailureConversion;
        const graph = yield* DesiredStateReader.graph;
        const collected = yield* collectMaterializeSteps({
          selection,
          desiredState: graph,
          releaseAgeEvaluation: "local-only",
          adapter,
        });
        const supplemental = yield* collectSupplementalSyncSteps({
          graph,
          planningGraph: graph,
          selection,
          collected,
          conversion: adapter,
          ...(selection.subjects === undefined ? {} : { subjects: selection.subjects }),
        });
        const steps: ReadonlyArray<SyncPlanStep> = [
          ...collected.steps,
          ...Option.toArray(supplemental.knowledgeStep),
          ...Option.toArray(supplemental.hooksStep),
          ...Option.toArray(supplemental.cleanupStep),
          ...Option.toArray(supplemental.instructionStep),
          ...Option.toArray(supplemental.retirementStep),
        ];
        return {
          cleanupSafe: collected.cleanupSafe,
          unassessed: collected.unassessed ?? [],
          managedOutputFacts: supplemental.managedOutputFacts,
          steps: steps.map((step) => ({
            key: step.key,
            label: step.label,
            readiness: step.readiness,
            message:
              step.readiness === "error"
                ? step.errorMessage
                : step.readiness === "warn"
                  ? step.warnings.map(warningText).join("; ")
                  : step.message,
            transitions: step.transitions ?? [],
            nativeLocations: step.artifact?.nativeLocations ?? [],
          })),
        };
      }),
      "observations",
    ),
  targetFailure,
  prepare: prepareSyncWorkspace,
  previewOrApply: previewOrApplySyncWorkspace,
  planMaterialization: planWorkspaceMaterialization,
  planAgentWithdrawal,
} as const;
