/**
 * Plan types for workspace operations.
 *
 * Uses a readiness-based model where each step carries its own `run` effect
 * (for ready/warn steps) or an error message (for error steps). A plan retains
 * the environment required by its executable steps so callers can compose
 * dependencies once at the command boundary.
 *
 * This module is the stable kernel home for the plan-pipeline primitives. It
 * is imported by the CLI, the lint module, and any shared-kernel consumer that
 * composes workspace Operations. The registry Worker SHALL NOT import it —
 * publish never applies fixes, so the plan pipeline tree-shakes out of the
 * Worker bundle.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect";
import type { NativeLocationOutcome } from "../locations/index.js";
import type * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { ErrorCodeSchema, type StepFailure, type FailureSuggestedAction } from "./errors.js";
import {
  EXTENSION_TYPE_TABLE,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { ArtifactChange, ProposedChange } from "./artifact-change.js";
import type { MaterializationTransition } from "./materialization-transition.js";
import type { AgentOutputStatus } from "./agent-output-status.js";
import type { DeprecationView } from "@agentxm/extension-model/unstable/extensions/deprecation";
import type { ArchivalView } from "@agentxm/extension-model/unstable/extensions/archival";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { PlannedPackageSource, ReleaseAgeOperationEvidence } from "./evidence.js";

import type { HookConfigurationValues } from "@agentxm/extension-model/unstable/hooks/manifest-schema";

type ExecutionPreferences =
  | {
      readonly type: "hook";
      readonly name: string;
      readonly configuration: HookConfigurationValues;
    }
  | {
      readonly type: "mcp-server";
      readonly name: string;
      /** Kind-owned declarations are decoded by the MCP review boundary using its canonical schemas. */
      readonly distribution?: unknown;
      readonly bindings?: unknown;
      readonly auth?: unknown;
      readonly authorizeDistributionSelection?: boolean;
    };

export const ExecutionChangeSchema = Schema.Struct({
  extensionType: Schema.Literals(["hook", "mcp-server"]),
  name: Schema.String,
  source: Schema.String,
  contentIdentity: Schema.String,
  targets: Schema.Array(Schema.String),
  registrations: Schema.Array(
    Schema.Struct({
      target: Schema.String,
      change: Schema.Literals(["added", "changed", "removed", "unchanged", "unknown"]),
    }),
  ),
  details: Schema.Array(Schema.String),
  secretReferences: Schema.Array(Schema.String),
  secretReferenceChanges: Schema.Struct({
    previous: Schema.Literals(["known", "unavailable"]),
    added: Schema.Array(Schema.String),
    removed: Schema.Array(Schema.String),
  }),
});
export type ExecutionChange = typeof ExecutionChangeSchema.Type;

const PlanPolicyIds = ["accept-warnings", "accept-execution-changes"] as const;

const PlanPolicyIdSchema = Schema.Literals(PlanPolicyIds);
export type PlanPolicyId = typeof PlanPolicyIdSchema.Type;

/**
 * Bounded blocking reason classes. Prose never carries a blocking reason on
 * its own; every blocked unit or operation names one of these classes.
 */
export const BlockingClassSchema = Schema.Literals([
  "approval-required",
  "override-required",
  "precondition-unmet",
  "dependency-failed",
  "dependency-cycle",
  "stale-candidate",
  "policy-excluded",
  "resource-conflict",
  "external-blocked",
  "human-required",
  "operation-aborted",
] as const).annotate({
  identifier: "BlockingClass",
  title: "Blocking Class",
  description: "Bounded reason class for work that did not proceed.",
});
export type BlockingClass = typeof BlockingClassSchema.Type;

/** Typed blocking carried by a unit result that did not proceed. */
export interface UnitBlocking {
  readonly class: BlockingClass;
  /** Machine-readable reference to the blocking unit or condition. */
  readonly reference?: string;
}

/**
 * How a confirmable condition may be approved. `preapprovable` (the default
 * when absent) accepts explicit preapproval from a command that offers it;
 * `interactive-only` accepts only an affirmative answer at a prompt, so no
 * flag and no unattended mode can satisfy it.
 */
const ConfirmableConsentSchema = Schema.Literals(["preapprovable", "interactive-only"]);

export const PlanRiskConditionSchema = Schema.Union([
  Schema.Struct({
    level: Schema.Literal("confirmable"),
    id: Schema.String,
    detail: Schema.String,
    consent: Schema.optional(ConfirmableConsentSchema),
  }),
  Schema.Struct({
    level: Schema.Literal("override-required"),
    id: Schema.String,
    policy: PlanPolicyIdSchema,
    requiredFlag: Schema.String,
    detail: Schema.String,
    executionChanges: Schema.optional(Schema.Array(ExecutionChangeSchema)),
  }),
  Schema.Struct({
    level: Schema.Literal("blocked"),
    id: Schema.String,
    detail: Schema.String,
    errorCode: ErrorCodeSchema,
  }),
]);
export type PlanRiskCondition = typeof PlanRiskConditionSchema.Type;

// -----------------------------------------------------------------------------
// Operation type
// -----------------------------------------------------------------------------

/**
 * Generic operation type used by all extension operation handlers.
 * Each operation is identified by a string name and carries typed args.
 */
export interface Operation<TName extends string, TArgs> {
  readonly name: TName;
  readonly args: TArgs;
}

// -----------------------------------------------------------------------------
// Step result types
// -----------------------------------------------------------------------------

export const ArtifactMechanismSchema = Schema.Literals(["symlink", "copy"] as const);
type ArtifactMechanism = typeof ArtifactMechanismSchema.Type;

/** Resolved manifest changes; null denotes an absent dependency. */
export const PackMembershipDeltaSchema = Schema.Struct({
  pack: Schema.String,
  members: Schema.Array(
    Schema.Union([
      Schema.Struct({ member: Schema.String, before: Schema.Null, after: Schema.String }),
      Schema.Struct({ member: Schema.String, before: Schema.String, after: Schema.Null }),
      Schema.Struct({ member: Schema.String, before: Schema.String, after: Schema.String }),
    ]),
  ),
});
export type PackMembershipDelta = typeof PackMembershipDeltaSchema.Type;

/** The desired extensions affected by a single, possibly multi-pack withdrawal. */
export const PackWithdrawalSchema = Schema.Array(
  Schema.Struct({
    pack: Schema.String,
    registrationOnly: Schema.Boolean,
    removedMembers: Schema.Array(Schema.String),
    retainedMembers: Schema.Array(Schema.String),
  }),
);

export interface JobStepArtifact {
  readonly embedded?: ReadonlyArray<{
    readonly purl: string;
    readonly key: string;
    readonly path: string;
    readonly retained: string;
    readonly entries: number;
    readonly bytes: number;
    readonly previous?: string;
    readonly content: "changed" | "unchanged" | "new";
  }>;
  /** Informational execution withdrawals; these do not require execution-change consent. */
  readonly executionChanges?: ReadonlyArray<ExecutionChange>;
  /** Proposed or settled children of a reconciliation closure, keyed by planned unit. */
  readonly members?: ReadonlyArray<{
    readonly id: string;
    /** The child's display label, as its own row would name it. */
    readonly label: string;
    readonly changed: boolean;
    readonly artifact: JobStepArtifact;
  }>;
  readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
  readonly path: string;
  readonly scope: "project" | "user";
  readonly agents?: ReadonlyArray<string>;
  readonly version?: string;
  readonly change: ArtifactChange;
  readonly mechanism?: ArtifactMechanism;
  readonly previousVersion?: string;
  readonly fileCount?: number;
  readonly targets?: ReadonlyArray<JobStepArtifactTarget>;
  /** Observed retained, absent, or unresolved state; these are not write targets. */
  readonly references?: ReadonlyArray<JobStepArtifactReference>;
  readonly agentOutputStatuses?: ReadonlyArray<AgentOutputStatus>;
  readonly source?: JobStepArtifactSource;
  readonly managedRegions?: ReadonlyArray<JobStepManagedRegion>;
  readonly packMembership?: PackMembershipDelta;
  readonly packWithdrawal?: typeof PackWithdrawalSchema.Type;
  /** Remaining origins for each retained member in the human withdrawal ledger. */
  readonly retainedMemberOrigins?: Readonly<Record<string, ReadonlyArray<string>>>;
  /** Remaining pack routes after the requested direct declaration is withdrawn. */
  readonly retainedByPacks?: ReadonlyArray<string>;
  /** Registry lifecycle evidence captured when the candidate was resolved. */
  readonly registryLifecycle?: RegistryLifecycleEvidence;
  /** Evidence for an explicit cross-authority replacement. */
  readonly sourceSwitch?: SourceSwitchEvidence;
  /**
   * After an applied update, where the installed package's root CHANGELOG.md
   * is and which versions after `previousVersion`, up to and including
   * `version`, have entries there; `versions` is empty when none does. Never
   * the entries' text.
   */
  readonly changelog?: {
    readonly path: string;
    readonly versions: ReadonlyArray<string>;
  };
}

/**
 * How the bytes a planned rewrite or removal replaces compare with what AXM
 * last recorded writing there. `modified` means the output was edited since;
 * `unrecorded` means AXM has no record of writing it. Informational only.
 */
export type JobStepLastWrite = "matches" | "modified" | "unrecorded";

export interface JobStepManagedRegion {
  readonly unitId: string;
  readonly path: string;
  /** Owning output from the desired graph. */
  readonly owner: string;
  readonly lastWrite?: JobStepLastWrite;
}

export interface JobStepArtifactReference {
  readonly path: string;
  readonly state: "retained" | "absent" | "unknown";
  readonly reason: string;
  readonly unitId?: string;
  readonly owner?: string;
}

export interface JobStepArtifactTarget {
  readonly path: string;
  readonly change: ArtifactChange;
  readonly agentIds?: ReadonlyArray<string>;
  readonly unitId?: string;
  readonly owner?: string;
  readonly entryName?: string;
  /** Present when the target replaces existing bytes; see {@link JobStepLastWrite}. */
  readonly lastWrite?: JobStepLastWrite;
}

interface JobStepArtifactSource {
  readonly type: string;
  readonly origin: string;
  readonly ref?: string;
  readonly directory?: string;
  readonly gitTreeHash?: string;
}

/** A migration has an identity and a safe next step even inside a Pack. */
export type OperationWarning =
  | string
  | { readonly extensionRef: string; readonly deprecation: DeprecationView }
  | { readonly extensionRef: string; readonly archival: ArchivalView };

export interface RegistryLifecycleEvidence {
  readonly archival?: ArchivalView;
  readonly deprecation?: DeprecationView;
}

export type SourceSwitchFamily = "registry" | "git" | "path" | "http" | "package";

export interface SourceSwitchEndpoint {
  readonly family: SourceSwitchFamily;
  readonly locator: string;
  readonly resolution: string;
  readonly treeIntegrity: string;
}

export interface PackMemberSourceSwitchEndpoint {
  readonly family: SourceSwitchFamily | "workspace";
  readonly locator: string;
  readonly resolution: string;
}

type PackMemberSourceSwitchDisposition =
  "added" | "removed" | "retained" | "source-changed" | "version-changed" | "unchanged";

export interface PackMemberSourceSwitchEvidence {
  readonly member: string;
  readonly disposition: PackMemberSourceSwitchDisposition;
  readonly before?: PackMemberSourceSwitchEndpoint;
  readonly after?: PackMemberSourceSwitchEndpoint;
}

export interface SourceSwitchEvidence {
  readonly before: SourceSwitchEndpoint;
  readonly after: SourceSwitchEndpoint;
  readonly content: "equivalent" | "changed";
  readonly dependencies: {
    readonly effect: "not-applicable" | "unchanged" | "changed";
    readonly added: ReadonlyArray<string>;
    readonly removed: ReadonlyArray<string>;
    readonly changed: ReadonlyArray<string>;
  };
  readonly managedOutputs: {
    readonly effect: "reconcile";
    readonly detail: string;
  };
  readonly guarantees: {
    readonly gained: ReadonlyArray<string>;
    readonly lost: ReadonlyArray<string>;
  };
  /** Complete member diff when the switched extension is a Pack. */
  readonly packMembers?: ReadonlyArray<PackMemberSourceSwitchEvidence>;
}

export type JobStepResult<Output = never> =
  | ({
      readonly result: "success";
      readonly message: string;

      readonly warnings?: ReadonlyArray<OperationWarning>;
      readonly links?: { readonly html: string };
      readonly output?: Output;
    } & (
      | { readonly artifact: JobStepArtifact; readonly disposition?: never }
      | {
          readonly artifact?: undefined;
          readonly disposition: "committed" | "skipped" | "unchanged";
        }
    ))
  | {
      readonly result: "error";
      readonly message: string;
      readonly error: StepFailure;
      /** Operation facts established before the step failed. */
      readonly output?: Output;
      /** Present when the unit was prevented rather than failing on its own. */
      readonly blocking?: UnitBlocking;
    };

// -----------------------------------------------------------------------------
// Planned step types (readiness-based discriminated union)
// -----------------------------------------------------------------------------

/**
 * What one observation of an extension's accepted canonical package found,
 * made by a planner with exactly this type and name and no proposed desired
 * node, handed on only within the owner call or planning read phase that
 * made it. A planning step hands it to acquisition settlement in the same
 * planning read phase, which drops it; it never reaches execution.
 */
export interface AcceptedContentObservation {
  readonly type: ExtensionRef["type"];
  readonly name: string;
  /** The usable package's root and the content key of the ref it restores; absent when unusable. */
  readonly usable?: { readonly path: string; readonly contentKey: string };
}

interface PlannedStepCommon {
  /** This selection contributes an active Rule or Knowledge bundle, even on a no-op install. */
  readonly contributesInstructions?: boolean;
  /** An instruction projection or constraint gate with no component of its own. */
  readonly requiresInstructionReadiness?: true;
  /** Workspace identities acted on by this step. A shared output has no subject of its own. */
  readonly subjects?: ReadonlyArray<{
    readonly type: ExtensionType;
    readonly name: string;
    readonly unavailable?: "not-applicable" | StepFailure;
  }>;
  readonly transitions?: ReadonlyArray<MaterializationTransition>;
  readonly key?: string;
  readonly dependsOn?: ReadonlyArray<string>;
  /** Read-only inputs fingerprinted with this step, distinct from its write footprint. */
  readonly materialPaths?: ReadonlyArray<string>;
  readonly label: string;
  readonly agentOutputStatuses?: ReadonlyArray<AgentOutputStatus>;
  readonly registryLifecycle?: RegistryLifecycleEvidence;
  /** The sources this unit selects, including retained members of a shared package. */
  readonly packageSources?: ReadonlyArray<PlannedPackageSource>;
  /** Accepted members of the Pack graph this proposal replaces. */
  readonly previousPackMembers?: ReadonlyArray<{
    readonly ref: ExtensionRef;
    readonly retained: boolean;
  }>;
  /** Accepted packages observed earlier in this planning read phase. */
  readonly acceptedContent?: ReadonlyArray<AcceptedContentObservation>;
  /** Exact external sources this step makes agent-readable, including retained content. */
  readonly exposureRefs?: ReadonlyArray<ExtensionRef>;
  readonly executionPreferences?: ReadonlyArray<ExecutionPreferences>;
  /**
   * A resolution-only update has no writes, acquisition or exposure. Its
   * artifact identifies the selection, not an observed installation. Only
   * declared material inputs and the workspace documents authorize it.
   */
  readonly selectionOnly?: true;
}

/** Only runnable sources requiring bytes participate in acquisition. */
export const acquisitionRefsForStep = (step: PlannedJobStep<unknown, unknown>) =>
  step.readiness === "error"
    ? []
    : (step.packageSources ?? []).filter((source) => source.acquire).map((source) => source.ref);

/** An artifact supplies its own proposal. Work without one must state what it proposes. */
type RunnableStep = PlannedStepCommon &
  (
    | { readonly artifact: JobStepArtifact; readonly proposal?: never }
    | { readonly artifact?: undefined; readonly proposal: ProposedChange }
  );

export type ReadyJobStep<Requirements = never, Output = never> = RunnableStep & {
  readonly readiness: "ready";
  readonly message?: string;
  readonly run: Effect.Effect<JobStepResult<Output>, StepFailure, Requirements>;
};

export type WarnJobStep<Requirements = never, Output = never> = RunnableStep & {
  readonly readiness: "warn";
  readonly warnings: ReadonlyArray<OperationWarning>;
  readonly run: Effect.Effect<JobStepResult<Output>, StepFailure, Requirements>;
};

interface ErrorJobStep extends PlannedStepCommon {
  readonly artifact?: JobStepArtifact | undefined;
  readonly proposal?: ProposedChange;
  readonly readiness: "error";
  readonly errorMessage: string;
  /** Preserve the cause when this unit already failed during preparation. */
  readonly failure?: StepFailure;
  /** Semantic blockers already represented in Plan.riskConditions. */
  readonly blockingConditionIds?: ReadonlyArray<string>;
}

export type PlannedJobStep<Requirements = never, Output = never> =
  ReadyJobStep<Requirements, Output> | WarnJobStep<Requirements, Output> | ErrorJobStep;

/** Replacing an artifact also replaces any prior artifactless decision. */
export function withStepArtifact<R, A>(
  step: ReadyJobStep<R, A> | WarnJobStep<R, A>,
  artifact: JobStepArtifact,
): (ReadyJobStep<R, A> | WarnJobStep<R, A>) & { readonly artifact: JobStepArtifact };
export function withStepArtifact<R, A>(
  step: PlannedJobStep<R, A>,
  artifact: JobStepArtifact,
): PlannedJobStep<R, A> & { readonly artifact: JobStepArtifact };
export function withStepArtifact<R, A>(
  step: PlannedJobStep<R, A>,
  artifact: JobStepArtifact,
): PlannedJobStep<R, A> & { readonly artifact: JobStepArtifact } {
  const { proposal: _proposal, ...rest } = step;
  return { ...rest, artifact };
}

export const stepProposal = (step: PlannedJobStep<unknown, unknown>): ProposedChange =>
  step.artifact?.change ?? step.proposal ?? "unknown";

export const withResultArtifact = <
  T extends Extract<JobStepResult<unknown>, { result: "success" }>,
>(
  result: T,
  artifact: JobStepArtifact,
) => {
  const { disposition, artifact: _artifact, ...rest } = result;
  if (disposition === "skipped") return { ...rest, disposition };
  return { ...rest, artifact };
};

export const successfulStepState = (
  result: Extract<JobStepResult<unknown>, { result: "success" }>,
): "committed" | "unchanged" | "skipped" =>
  result.artifact === undefined
    ? result.disposition
    : result.artifact.change === "unchanged"
      ? "unchanged"
      : "committed";

// -----------------------------------------------------------------------------
// Completed step type (after execution)
// -----------------------------------------------------------------------------

export interface CompletedJobStep<Output = never> {
  readonly proposal: ProposedChange;
  readonly transitions?: ReadonlyArray<MaterializationTransition>;
  readonly key?: string;
  readonly label: string;
  readonly blockedBy?: ReadonlyArray<string>;
  readonly registryLifecycle?: RegistryLifecycleEvidence;
  readonly agentOutputStatuses?: ReadonlyArray<AgentOutputStatus>;
  readonly result: JobStepResult<Output>;
}

// -----------------------------------------------------------------------------
// Job and Plan types
// -----------------------------------------------------------------------------

type JobExecutionPolicy = "fail-fast" | "best-effort";

export interface Job<Requirements = never, Output = never> {
  readonly steps: ReadonlyArray<PlannedJobStep<Requirements, Output>>;
  readonly concurrency: "unbounded" | number;
  /**
   * Defaults to ordered fail-fast execution. Use `best-effort` only when every
   * sibling step is independent, including readiness failures; a failure still
   * blocks subsequent jobs.
   */
  readonly executionPolicy?: JobExecutionPolicy;
}

/**
 * Typed render vocabulary a planner declares for its operation; replaces
 * verb and subject inference from plan names.
 */
export interface OperationPresentation {
  /** Child units that withdraw an installation, even when they update a shared file. */
  readonly removalIds?: ReadonlyArray<string>;
  readonly verb: {
    /** e.g. "update" */
    readonly imperative: string;
    /** Optional plan word for a created artifact when it differs from "install". */
    readonly create?: string;
    /** Summary when this operation leaves its subject unchanged. */
    readonly unchanged?: string;
    /** e.g. "Updated" */
    readonly past: string;
    /** e.g. "Updating" */
    readonly gerund: string;
  };
  readonly subject: {
    /** Number of subjects when one atomic unit represents a batch. */
    readonly batchSize?: number;
    readonly singular: string;
    readonly plural: string;
  };
}

/** Presentation for an operation on one extension type (or extensions generally). */
export const operationPresentation = (
  verb: OperationPresentation["verb"],
  type?: ExtensionType,
): OperationPresentation => ({
  verb,
  subject:
    type === undefined
      ? { singular: "extension", plural: "extensions" }
      : {
          singular: EXTENSION_TYPE_TABLE[type].sentenceLabel,
          plural: EXTENSION_TYPE_TABLE[type].pluralSentenceLabel,
        },
});

/** Fallback vocabulary for planners that declare no presentation. */
export const defaultOperationPresentation: OperationPresentation = {
  verb: { imperative: "apply", past: "Applied", gerund: "Applying" },
  subject: { singular: "change", plural: "changes" },
};

/** Use a plan's vocabulary or the default wording for a generic change. */
export const presentationOf = (plan: {
  readonly presentation?: OperationPresentation;
}): OperationPresentation => plan.presentation ?? defaultOperationPresentation;

export const OperationPreconditionSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  status: Schema.Literals(["met", "unmet"] as const),
  detail: Schema.optional(Schema.String),
  blockedOn: Schema.optional(Schema.Literal("human")),
  command: Schema.optional(Schema.String),
}).annotate({
  identifier: "OperationPrecondition",
  title: "Operation Precondition",
  description: "A condition that must be satisfied before an operation can apply.",
});

export type OperationPrecondition = typeof OperationPreconditionSchema.Type;

export interface Plan<Requirements = never, Output = never> {
  readonly _tag: "Plan";
  readonly name: string;
  readonly description: Option.Option<string>;
  readonly jobs: ReadonlyArray<Job<Requirements, Output>>;
  readonly releaseAge?: ReleaseAgeOperationEvidence;
  readonly preconditions?: ReadonlyArray<OperationPrecondition>;
  /** Typed render vocabulary for this operation's human output. */
  readonly presentation?: OperationPresentation;
  /** Semantic conditions evaluated by the shared execution-policy boundary. */
  readonly riskConditions?: ReadonlyArray<PlanRiskCondition>;
  /** Recovery specific to an operation that cannot currently be applied. */
  readonly failureSuggestions?: ReadonlyArray<FailureSuggestedAction>;
  /** Persisted inputs outside workspace state that materially determine this plan. */
  readonly materialPaths?: ReadonlyArray<string>;
  /** Local plans roll back candidate-wide; remote effects report truthful partial outcomes. */
  readonly executionCapabilities?: PlanExecutionCapabilities;
}

/**
 * What a plan promises about undoing itself. A producer declares this so the
 * atomicity a result reports is the one the plan's owner decided.
 */
export interface PlanExecutionCapabilities {
  readonly rollback: "local-atomic" | "non-rollbackable";
}

// -----------------------------------------------------------------------------
// Executed plan types (after apply)
// -----------------------------------------------------------------------------

interface ExecutedJob<Output = never> {
  readonly steps: ReadonlyArray<CompletedJobStep<Output>>;
  readonly concurrency: "unbounded" | number;
  readonly executionPolicy?: JobExecutionPolicy;
}

export interface ExecutedPlan<Output = never> {
  readonly _tag: "ExecutedPlan";
  readonly name: string;
  readonly description: Option.Option<string>;
  readonly jobs: ReadonlyArray<ExecutedJob<Output>>;
  readonly releaseAge?: ReleaseAgeOperationEvidence;
  readonly preconditions?: ReadonlyArray<OperationPrecondition>;
  readonly riskConditions?: ReadonlyArray<PlanRiskCondition>;
  readonly candidateId?: string;
}
