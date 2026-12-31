/**
 * Operation result — the single truthful value every plan-family command
 * terminates with.
 *
 * One `OperationResult` is produced at every termination path of a
 * plan-family invocation (preview, blocked, cancelled, applied, partial,
 * failed, interrupted). The operation outcome is a pure derivation over the
 * unit terminal multiset and the operation-level events the value carries, and
 * the exit code is a pure mapping from that outcome. Every channel — machine
 * document, human render, telemetry — projects this value; none re-derives its
 * own account of what happened.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  isExtensionType,
  isExtensionTypePlural,
  toExtensionType,
  parseExtensionFqnParts,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import { stepProposal, successfulStepState } from "./plan.js";
import { proposesChange, type ArtifactChange, type ProposedChange } from "./artifact-change.js";
import type * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { WorkspaceRecoveryEntry } from "../settlement/index.js";

import { type ErrorCode, type StepFailure, type FailureSuggestedAction } from "./errors.js";
import type { ReleaseAgeOperationEvidence } from "./evidence.js";

import type {
  BlockingClass,
  CompletedJobStep,
  ExecutedPlan,
  Job,
  JobStepArtifact,
  OperationWarning,
  OperationPrecondition,
  OperationPresentation,
  PlanRiskCondition,
  PlannedJobStep,
  RegistryLifecycleEvidence,
} from "./plan.js";
import type { AgentOutputStatus } from "./agent-output-status.js";
import type { MaterializationTransition } from "./materialization-transition.js";

// -----------------------------------------------------------------------------
// Canonical vocabulary
// -----------------------------------------------------------------------------

/**
 * Canonical unit states. `planned` and `ready` are pre-terminal and appear only
 * in preview-mode and not-executed results; the rest are terminal.
 * Warnings annotate a state and are never a state of their own.
 */
export const UnitStateSchema = Schema.Literals([
  "planned",
  "ready",
  "committed",
  "unchanged",
  "failed",
  "rolled-back",
  "blocked",
  "skipped",
  "cancelled",
  // Started but not settled when the operation stopped; the disposition
  // carries the durable-effect fact (restored, retained, or unknown).
  "interrupted",
] as const).annotate({
  identifier: "UnitState",
  title: "Unit State",
  description: "Canonical lifecycle state of one unit of work.",
});
export type UnitState = typeof UnitStateSchema.Type;

/** Lifecycle phase in which an operation event (blocking, waiting) occurred. */
export const OperationPhaseSchema = Schema.Literals([
  // Resolving requested sources into concrete extensions, before planning.
  "resolution",
  "planning",
  "preview",
  "confirmation",
  "validation",
  "acquisition",
  "apply",
  "verification",
  "restoration",
] as const).annotate({
  identifier: "OperationPhase",
  title: "Operation Phase",
  description: "Lifecycle phase of a plan-family operation.",
});
export type OperationPhase = typeof OperationPhaseSchema.Type;

/** Canonical operation terminal outcomes. */
export const OperationOutcomeSchema = Schema.Literals([
  "previewed",
  "applied",
  "no-op",
  "partial",
  "failed",
  "blocked",
  "cancelled",
  "interrupted",
] as const).annotate({
  identifier: "OperationOutcome",
  title: "Operation Outcome",
  description: "Canonical terminal outcome of a plan-family operation.",
});
export type OperationOutcome = typeof OperationOutcomeSchema.Type;

/** Atomicity class that a closure declares and that an execution applies. */
export const AtomicityClassSchema = Schema.Literals([
  "closure-atomic",
  "non-rollbackable",
] as const).annotate({
  identifier: "AtomicityClass",
  title: "Atomicity Class",
  description: "Failure-atomicity class of an operation's durable effects.",
});
export type AtomicityClass = typeof AtomicityClassSchema.Type;

/** Post-termination disposition of one unit's durable effects. */
export const UnitDispositionSchema = Schema.Literals([
  "restored",
  "retained",
  "untouched",
  // Settlement was not observed before the operation stopped: the unit's
  // durable effects may or may not exist. Only evidenced states are reported;
  // unknown is the evidenced absence of settlement, never a guess.
  "unknown",
] as const).annotate({
  identifier: "UnitDisposition",
  title: "Unit Disposition",
  description: "What became of a unit's durable effects after termination.",
});
export type UnitDisposition = typeof UnitDispositionSchema.Type;

// -----------------------------------------------------------------------------
// Typed blocking
// -----------------------------------------------------------------------------

/**
 * A typed blocking condition: what class of condition prevented work, which
 * subject it blocked, in which phase it was determined, and — where one exists
 * — the machine-readable escape that resolves it.
 */
export interface OperationBlock {
  readonly class: BlockingClass;
  readonly subject: string;
  readonly phase: OperationPhase;
  readonly detail: string;
  /**
   * Cause class carried for blocking classes whose exit is not pinned by the
   * class alone (`precondition-unmet`, `external-blocked`).
   */
  readonly causeCode?: ErrorCode;
  /** Machine-readable reference to what blocked the subject. */
  readonly reference?: string;
  readonly escape?: FailureSuggestedAction;
}

// -----------------------------------------------------------------------------
// Units
// -----------------------------------------------------------------------------

export interface UnitResult<Output = never> {
  /** Original decision for a planned unit, retained even if execution fails. */
  readonly proposal?: ProposedChange;
  readonly transitions?: ReadonlyArray<MaterializationTransition>;
  /** Stable identity: the planned step key where one exists, else the label. */
  readonly id: string;
  readonly label: string;
  readonly state: UnitState;
  /** Present on units of a failed or interrupted closure. */
  readonly disposition?: UnitDisposition;
  /** Present exactly when `state` is `blocked`. */
  readonly blocking?: OperationBlock;
  readonly message?: string;
  /** Annotations on the state, never a state of their own. */
  readonly warnings?: ReadonlyArray<OperationWarning>;
  readonly error?: StepFailure;
  readonly artifact?: JobStepArtifact;
  readonly agentOutputStatuses?: ReadonlyArray<AgentOutputStatus>;
  readonly registryLifecycle?: RegistryLifecycleEvidence;
  readonly links?: { readonly html: string };
  readonly output?: Output;
}

// -----------------------------------------------------------------------------
// Operation-level events and evidence
// -----------------------------------------------------------------------------

interface OperationInterruption {
  readonly signal: "SIGINT" | "SIGTERM";
  /**
   * Durable-state disposition of attempted work at the stopping point:
   * `restored` when the closure rolled it back, `retained` when settled
   * commits stand, `unknown` when a started unit's settlement was not
   * observed, and `untouched` when nothing was attempted.
   */
  readonly disposition: UnitDisposition;
}

/** One observed durable change or restoration. */
export interface OperationFootprintEntry {
  readonly path: string;
  readonly change: "created" | "modified" | "removed" | "restored";
}

/**
 * Machine-readable recovery content accompanying a `failed`, `partial`, or
 * `interrupted` outcome: what durable state was retained rather than restored
 * and what action resolves it. It never blocks a later invocation — the next
 * mutation converges from the current workspace state.
 */
export interface OperationRecovery {
  readonly retained: ReadonlyArray<string>;
  readonly entries: ReadonlyArray<WorkspaceRecoveryEntry>;
  /** OS-temporary directory preserving pre-change snapshots, when it survives. */
  readonly snapshotDir?: string;
  readonly actions: ReadonlyArray<FailureSuggestedAction>;
}

// -----------------------------------------------------------------------------
// The result
// -----------------------------------------------------------------------------

export interface OperationAtomicity {
  /** The class the operation's closures declared. */
  readonly declared: AtomicityClass;
  /**
   * The class that actually applied to durable effects: `closure-atomic`
   * when effects were fully restored or never made; `non-rollbackable` when
   * effects were retained, by design or because restoration failed.
   */
  readonly applied: AtomicityClass;
}

export interface OperationResult<Output = never> {
  readonly _tag: "OperationResult";
  readonly name: string;
  readonly description: Option.Option<string>;
  readonly mode: "preview" | "apply";
  readonly candidateId?: string;
  readonly atomicity: OperationAtomicity;
  readonly units: ReadonlyArray<UnitResult<Output>>;
  /** The user declined a required confirmation before any mutation. */
  readonly declined?: boolean;
  /** Escape or interrupted input does not express a preference to keep an extension. */
  readonly confirmationDismissed?: boolean;
  /** Operation-level typed blocking; nothing was attempted. */
  readonly blocking?: OperationBlock;
  /** Operation-level failure cause, carrying the cause class for the exit. */
  readonly failure?: StepFailure;
  readonly interruption?: OperationInterruption;
  /** A flag-requested divergence check found divergence on a preview. */
  readonly divergence?: boolean;
  /**
   * A preview whose replacements come from a source that cannot state the
   * permissions of its files: apply compares the staged files with the
   * installed copies and refuses a replacement that would widen them.
   */
  readonly stagedPermissionCheck?: boolean;
  /** Observed durable footprint reported by the mutation layers. */
  readonly footprint?: ReadonlyArray<OperationFootprintEntry>;
  readonly recovery?: OperationRecovery;
  readonly presentation?: OperationPresentation;
  readonly releaseAge?: ReleaseAgeOperationEvidence;
  readonly preconditions?: ReadonlyArray<OperationPrecondition>;
  readonly riskConditions?: ReadonlyArray<PlanRiskCondition>;
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction>;
}

// -----------------------------------------------------------------------------
// Pure derivations: outcome, counts, exit code, ok
// -----------------------------------------------------------------------------

export interface UnitStateCounts {
  readonly total: number;
  readonly planned: number;
  readonly ready: number;
  readonly committed: number;
  readonly unchanged: number;
  readonly failed: number;
  readonly rolledBack: number;
  readonly blocked: number;
  readonly skipped: number;
  readonly cancelled: number;
  readonly interrupted: number;
  /** Annotation count, outside the state partition. */
  readonly warnings: number;
}

/** Count resolved units by state, including zero counts for states that did not occur. */
export const countUnitStates = (units: ReadonlyArray<UnitResult<unknown>>): UnitStateCounts => {
  let planned = 0;
  let ready = 0;
  let committed = 0;
  let unchanged = 0;
  let failed = 0;
  let rolledBack = 0;
  let blocked = 0;
  let skipped = 0;
  let cancelled = 0;
  let interrupted = 0;
  let warnings = 0;
  for (const unit of units) {
    warnings += unit.warnings?.length ?? 0;
    switch (unit.state) {
      case "planned":
        planned += 1;
        break;
      case "ready":
        ready += 1;
        break;
      case "committed":
        committed += 1;
        break;
      case "unchanged":
        unchanged += 1;
        break;
      case "failed":
        failed += 1;
        break;
      case "rolled-back":
        rolledBack += 1;
        break;
      case "blocked":
        blocked += 1;
        break;
      case "skipped":
        skipped += 1;
        break;
      case "cancelled":
        cancelled += 1;
        break;
      case "interrupted":
        interrupted += 1;
        break;
    }
  }
  return {
    total: units.length,
    planned,
    ready,
    committed,
    unchanged,
    failed,
    rolledBack,
    blocked,
    skipped,
    cancelled,
    interrupted,
    warnings,
  };
};

/**
 * The operation outcome follows from the result's
 * operation-level events and its unit terminal multiset:
 *
 * - an external termination request resolves `interrupted`;
 * - a typed blocking condition that prevented execution resolves `blocked`;
 * - a declined confirmation resolves `cancelled`;
 * - preview mode with planned units resolves `previewed`;
 * - an empty preview resolves `no-op`;
 * - otherwise the multiset decides: restored work is `failed` (with its
 *   rollback report), surviving commits plus failures are `partial`, commits
 *   alone are `applied`, and zero state-changing effects are `no-op`.
 */
export const deriveOperationOutcome = (
  operationResult: OperationResult<unknown>,
): OperationOutcome => {
  if (operationResult.interruption !== undefined) return "interrupted";
  if (operationResult.blocking !== undefined) return "blocked";
  if (operationResult.declined === true) return "cancelled";
  if (operationResult.mode === "preview" && operationResult.units.length > 0) return "previewed";
  const counts = countUnitStates(operationResult.units);
  if (counts.rolledBack > 0) return "failed";
  const attemptedFailures = counts.failed + counts.blocked;
  const operationFailed = operationResult.failure !== undefined;
  if (counts.committed > 0) {
    return attemptedFailures > 0 || operationFailed ? "partial" : "applied";
  }
  if (attemptedFailures > 0 || operationFailed) return "failed";
  return "no-op";
};

// -----------------------------------------------------------------------------
// Unit construction from plan machinery
// -----------------------------------------------------------------------------

/**
 * The extension a step key names, read back from `toStepKey`'s grammar: the
 * type before the first `:`, then the name, owner-qualified for a Pack. A key
 * of another shape — a projection, a readback, a gate, or an extension key
 * carrying a suffix — names no extension, and a consumer that has to select
 * an extension by name treats such a unit as one it cannot identify.
 */
export const extensionFromStepKey = (
  key: string,
): { readonly type: ExtensionType; readonly name: string } | undefined => {
  const separator = key.indexOf(":");
  if (separator === -1) return undefined;
  const type = key.slice(0, separator);
  const rest = key.slice(separator + 1);
  if (!isExtensionType(type) || rest.length === 0 || rest.includes(":")) return undefined;
  const name = type === "pack" ? rest.slice(rest.lastIndexOf("/") + 1) : rest;
  return name.length === 0 ? undefined : { type, name };
};

/** Partition ready units by intent. Other states belong to countUnitStates. */
export const summarizeProposals = (units: ReadonlyArray<UnitResult<unknown>>) => {
  const counts = {
    created: 0,
    updated: 0,
    removed: 0,
    unchanged: 0,
    skipped: 0,
    notApplicable: 0,
    unknown: 0,
  };
  for (const unit of units) {
    if (unit.state !== "ready") continue;
    if (unit.proposal === "not-applicable") counts.notApplicable++;
    else counts[unit.proposal ?? "unknown"]++;
  }
  return { ...counts, changing: counts.created + counts.updated + counts.removed };
};

/** Closure identifiers and manifest names can be qualified while leaf keys are local. */
const memberKey = (id: string): string => {
  if (id.startsWith("@")) {
    const extension = parseExtensionFqnParts(id);
    if (extension !== undefined)
      return extension.type === "pack"
        ? `pack:${extension.owner}/${extension.name}`
        : `${extension.type}:${extension.name}`;
  }
  const [type, name, rest] = id.split("/");
  return rest === undefined && name !== undefined && isExtensionTypePlural(type)
    ? `${toExtensionType(type)}:${name}`
    : id;
};

/** Extension children beyond the enclosing subject, including nested Pack closures. */
export const nestedMembers = (unit: UnitResult<unknown>) => {
  const parent = memberKey(unit.id);
  type Member = NonNullable<JobStepArtifact["members"]>[number];
  const members = new Map<string, Member>();
  const visit = (member: Member): void => {
    if (
      member.id !== parent &&
      extensionFromStepKey(member.id) !== undefined &&
      !members.get(member.id)?.changed
    )
      members.set(member.id, member);
    for (const child of member.artifact.members ?? []) visit(child);
  };
  for (const member of unit.artifact?.members ?? []) visit(member);
  return [...members.values()];
};

/**
 * Each pack member a set of units changes, keyed once even when two packs
 * share it, with the change it makes. The top-level units are not members.
 */
export const changedMembers = (
  units: ReadonlyArray<UnitResult<unknown>>,
  phase: "proposed" | "committed",
): ReadonlyMap<string, ArtifactChange> => {
  const members = new Map<string, ArtifactChange>();
  for (const unit of units) {
    const changing =
      phase === "proposed"
        ? unit.state === "ready" && proposesChange(unit.proposal)
        : unit.state === "committed";
    if (!changing || unit.artifact === undefined) continue;
    const { packMembership, packWithdrawal } = unit.artifact;
    if (packMembership !== undefined) {
      for (const { member, before, after } of packMembership.members)
        members.set(
          memberKey(member),
          before === null ? "created" : after === null ? "removed" : "updated",
        );
    } else if (packWithdrawal !== undefined) {
      for (const pack of packWithdrawal)
        for (const id of pack.removedMembers) members.set(memberKey(id), "removed");
    } else if (unit.artifact.members !== undefined) {
      for (const member of nestedMembers(unit))
        if (member.changed && !members.has(member.id))
          members.set(member.id, member.artifact.change);
    }
  }
  if (members.size === 0) return members;
  // A manifest edit can be keyed by the member used to request it. The
  // enclosing subject is the Pack whose declaration changes.
  for (const unit of units) {
    const withdrawal = unit.artifact?.packWithdrawal;
    if (withdrawal !== undefined) {
      for (const { pack } of withdrawal) members.delete(memberKey(pack));
    } else {
      members.delete(memberKey(unit.artifact?.packMembership?.pack ?? unit.id));
    }
  }
  return members;
};

/** Count a shared member once, separately from the top-level settlement units. */
export const changedMemberCount = (
  units: ReadonlyArray<UnitResult<unknown>>,
  phase: "proposed" | "committed",
): number => changedMembers(units, phase).size;

/** Identify a step by its stable key, falling back to its label when unkeyed. */
export const unitIdOf = (step: { readonly key?: string; readonly label: string }): string =>
  step.key ?? step.label;

/** A rendered region may carry advice without changing readiness or requiring approval. */
const regionWarnings = (artifact: JobStepArtifact | undefined) =>
  (artifact?.nativeLocations ?? []).flatMap((location) =>
    location.address.kind === "region" &&
    (location.state === "created" || location.state === "updated") &&
    location.reason !== undefined
      ? [location.reason]
      : [],
  );

/** Units of a plan that was not executed: planned readiness, typed blocking. */
export const plannedUnits = <Requirements, Output>(
  jobs: ReadonlyArray<Job<Requirements, Output>>,
): ReadonlyArray<UnitResult<Output>> =>
  jobs.flatMap((job) =>
    job.steps.map((step: PlannedJobStep<Requirements, Output>): UnitResult<Output> => {
      const base = {
        id: unitIdOf(step),
        proposal: stepProposal(step),
        label: step.label,
        ...(step.transitions === undefined ? {} : { transitions: step.transitions }),
        ...(step.artifact === undefined ? {} : { artifact: step.artifact }),
        ...(step.agentOutputStatuses === undefined
          ? {}
          : { agentOutputStatuses: step.agentOutputStatuses }),
        ...(step.registryLifecycle === undefined
          ? {}
          : { registryLifecycle: step.registryLifecycle }),
      };
      const notices = regionWarnings(step.artifact);
      switch (step.readiness) {
        case "ready":
          return {
            ...base,
            state: "ready",
            ...(notices.length === 0 ? {} : { warnings: notices }),
            ...(step.message === undefined || step.message.length === 0
              ? {}
              : { message: step.message }),
          };
        case "warn":
          return { ...base, state: "ready", warnings: [...step.warnings, ...notices] };
        case "error":
          if (step.failure !== undefined)
            return { ...base, state: "failed", message: step.errorMessage, error: step.failure };
          return {
            ...base,
            state: "blocked",
            message: step.errorMessage,
            blocking: {
              class: "precondition-unmet",
              subject: unitIdOf(step),
              phase: "planning",
              detail: step.errorMessage,
              ...(step.blockingConditionIds !== undefined && step.blockingConditionIds.length > 0
                ? { reference: step.blockingConditionIds[0] }
                : {}),
            },
          };
      }
    }),
  );

/**
 * Units of an executed plan. `restored: true` marks the closure-atomic
 * failure path where every committed effect was rolled back.
 */
export const executedUnits = <Output>(
  executed: ExecutedPlan<Output>,
  options?: { readonly restored?: boolean },
): ReadonlyArray<UnitResult<Output>> =>
  executed.jobs.flatMap((job) => job.steps.map((step) => executedUnit(step, options)));

export const executedUnit = <Output>(
  step: CompletedJobStep<Output>,
  options?: { readonly restored?: boolean },
): UnitResult<Output> => {
  const base = {
    id: unitIdOf(step),
    proposal: step.proposal,
    label: step.label,
    ...(step.transitions === undefined ? {} : { transitions: step.transitions }),
    ...(step.agentOutputStatuses === undefined
      ? {}
      : { agentOutputStatuses: step.agentOutputStatuses }),
    ...(step.registryLifecycle === undefined ? {} : { registryLifecycle: step.registryLifecycle }),
  };
  if (step.result.result === "success") {
    const warnings = [...(step.result.warnings ?? []), ...regionWarnings(step.result.artifact)];
    const success = {
      ...base,
      ...(step.result.message.length === 0 ? {} : { message: step.result.message }),
      ...(warnings.length > 0 ? { warnings } : {}),
      ...(step.result.artifact === undefined ? {} : { artifact: step.result.artifact }),
      ...(step.result.links === undefined ? {} : { links: step.result.links }),
      ...(step.result.output === undefined ? {} : { output: step.result.output }),
    };
    const state = successfulStepState(step.result);
    if (state !== "committed") return { ...success, state };
    if (options?.restored === true) {
      return { ...success, state: "rolled-back", disposition: "restored" };
    }
    return { ...success, state: "committed" };
  }
  const failureBase = {
    ...base,
    message: step.result.message,
    error: step.result.error,
    ...(step.result.output === undefined ? {} : { output: step.result.output }),
  };
  const blocking = step.result.blocking;
  if (blocking !== undefined) {
    return {
      ...failureBase,
      state: "blocked",
      ...(options?.restored === true ? { disposition: "untouched" as const } : {}),
      blocking: {
        class: blocking.class,
        subject: unitIdOf(step),
        phase: "apply",
        detail: step.result.message,
        ...(blocking.reference === undefined ? {} : { reference: blocking.reference }),
      },
    };
  }
  return {
    ...failureBase,
    state: "failed",
    ...(options?.restored === true ? { disposition: "restored" as const } : {}),
  };
};

/**
 * Stable-identity ordering for machine documents. Code-unit comparison, not
 * locale collation, so the order is identical on every host.
 */
export const unitsByStableIdentity = <Output>(
  units: ReadonlyArray<UnitResult<Output>>,
): ReadonlyArray<UnitResult<Output>> =>
  [...units].sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));

// -----------------------------------------------------------------------------
// Construction helper
// -----------------------------------------------------------------------------

export interface MakeOperationResultArgs<Output> {
  readonly name: string;
  readonly description: Option.Option<string>;
  readonly mode: "preview" | "apply";
  readonly atomicity: OperationAtomicity;
  readonly units: ReadonlyArray<UnitResult<Output>>;
  readonly candidateId?: string | undefined;
  readonly declined?: boolean | undefined;
  readonly blocking?: OperationBlock | undefined;
  readonly failure?: StepFailure | undefined;
  readonly interruption?: OperationInterruption | undefined;
  readonly divergence?: boolean | undefined;
  readonly stagedPermissionCheck?: boolean | undefined;
  readonly footprint?: ReadonlyArray<OperationFootprintEntry> | undefined;
  readonly recovery?: OperationRecovery | undefined;
  readonly presentation?: OperationPresentation | undefined;
  readonly releaseAge?: ReleaseAgeOperationEvidence | undefined;
  readonly preconditions?: ReadonlyArray<OperationPrecondition> | undefined;
  readonly riskConditions?: ReadonlyArray<PlanRiskCondition> | undefined;
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction> | undefined;
}

/** Assemble a result from settled units and the operation evidence available to the caller. */
export const makeOperationResult = <Output = never>(
  args: MakeOperationResultArgs<Output>,
): OperationResult<Output> => ({
  _tag: "OperationResult",
  name: args.name,
  description: args.description,
  mode: args.mode,
  atomicity: args.atomicity,
  units: args.units,
  ...(args.candidateId === undefined ? {} : { candidateId: args.candidateId }),
  ...(args.declined === undefined ? {} : { declined: args.declined }),
  ...(args.blocking === undefined ? {} : { blocking: args.blocking }),
  ...(args.failure === undefined ? {} : { failure: args.failure }),
  ...(args.interruption === undefined ? {} : { interruption: args.interruption }),
  ...(args.divergence === undefined ? {} : { divergence: args.divergence }),
  ...(args.stagedPermissionCheck === true ? { stagedPermissionCheck: true } : {}),
  ...(args.footprint === undefined ? {} : { footprint: args.footprint }),
  ...(args.recovery === undefined ? {} : { recovery: args.recovery }),
  ...(args.presentation === undefined ? {} : { presentation: args.presentation }),
  ...(args.releaseAge === undefined ? {} : { releaseAge: args.releaseAge }),
  ...(args.preconditions === undefined ? {} : { preconditions: args.preconditions }),
  ...(args.riskConditions === undefined ? {} : { riskConditions: args.riskConditions }),
  ...(args.suggestions === undefined ? {} : { suggestions: args.suggestions }),
});

/** The atomicity class a plan declares; local plans default closure-atomic. */
export const declaredAtomicity = (plan: {
  readonly executionCapabilities?: { readonly rollback: "local-atomic" | "non-rollbackable" };
}): AtomicityClass =>
  plan.executionCapabilities?.rollback === "non-rollbackable"
    ? "non-rollbackable"
    : "closure-atomic";
