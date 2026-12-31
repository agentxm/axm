import { INSPECT_INSTALLED } from "./root/suggested-actions.js";
import { ReleaseAgeResultSchema, releaseAgeResultFields } from "./release-age-output.js";
import {
  warningText,
  renderSuggestedAction,
  ArtifactMechanismSchema,
  PackMembershipDeltaSchema,
  PackWithdrawalSchema,
  AtomicityClassSchema,
  BlockingClassSchema,
  FailureMetadataSchema,
  FailureProblemSchema,
  OperationOutcomeSchema,
  OperationPhaseSchema,
  OperationPreconditionSchema,
  PlanRiskConditionSchema,
  ExecutionChangeSchema,
  UnitDispositionSchema,
  UnitStateSchema,
  changedMemberCount,
  countUnitStates,
  ProposedChangeSchema,
  summarizeProposals,
  deriveOperationOutcome,
  makeOperationResult,
  OperationLifecycle,
  unitsByStableIdentity,
  type CommandInvocation,
  type FailureSuggestedAction,
  type JobStepArtifact,
  type OperationOutcome,
  type OperationResult,
  type UnitResult,
  type StepFailure,
  stepFailureRetryCanHelp,
  ArtifactChangeSchema,
  AgentOutputStatusSchema,
  operationNativeLocations,
  settledUnitNativeLocations,
  ErrorCodeSchema,
  MaterializationTransitionSchema,
} from "@agentxm/workspace-kernel/operations";
import { collectSensitiveStrings, redactCredentialText } from "@agentxm/host-primitives";
import type { CommandSettlementFailure } from "./cli-runtime/telemetry.js";
import { prepareTerminalFailure } from "./cli-runtime/terminal-diagnostics.js";
import {
  errorClassForAppErrorCode,
  ExitCode,
  appErrorCodeForExit,
  defaultTitleFor,
  redactAppErrorMetadata,
  redactSuggestedAction,
} from "./app-error/index.js";
/**
 * Plan<StepRequirements>-family machine document (`plan-result-v4`) and the emit boundary.
 *
 * `emitOperationResult` is the one place a plan-family command terminates:
 * it derives the outcome and exit code from the result with the shared
 * pure derivations, records completion semantics for telemetry, emits the
 * machine document, and projects the human render. No channel re-derives its
 * own account of what happened.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";
import { projectResultSchema } from "./cli-runtime/json-envelope.js";

import { Verbosity } from "./cli-flags/index.js";
import { SuggestedActionSchema } from "@agentxm/registry-protocol/unstable/suggested-action";
import {
  setCommandSemanticProperties,
  summarizeCommandOutcome,
  type CommandOutcomeSummary,
  type SourceKind,
  type SubjectType,
} from "./cli-runtime/index.js";

import { operationExitCode } from "./operation-exit-code.js";

import { SerializedErrorCauseSchema, serializeErrorCauseChain } from "./app-error/cause-chain.js";
import type { TargetedUpdatePublicContext } from "@agentxm/workspace-kernel/resolution";
import { DeprecationViewSchema } from "@agentxm/extension-model/unstable/extensions/deprecation";
import { ArchivalViewSchema } from "@agentxm/extension-model/unstable/extensions/archival";
import {
  createNativeLocationTable,
  isNativeMutation,
  NativeLocationRecordSchema,
  NativeReaderDeclarationSchema,
  NativeLocationReferenceSchema,
  type NativeLocationOutcome,
} from "@agentxm/workspace-kernel/locations";
import { CatalogExtensionTypeSchema } from "@agentxm/extension-model/unstable/extension-types";

import {
  operationDoc,
  operationAgentCoverage,
  previewApplies,
  unsettledUnits,
} from "./operation-view.js";
import { currentProjectName } from "./project-name.js";
import { resolveUserHome } from "@agentxm/workspace-kernel/workspace-state";
import { conditionDoc, emitResult } from "./screen/index.js";
import {
  currentWorkspaceScoping,
  suggestionsForScope,
  suggestionForWorkspace,
  type WorkspaceScoping,
} from "./root/shared/scoped-command.js";

export const PLAN_RESULT_CONTRACT = "plan-result-v4";

// -----------------------------------------------------------------------------
// Wire schemas
// -----------------------------------------------------------------------------

const AgentCoverageSchema = Schema.Struct({
  scope: Schema.Literals(["project", "user"] as const),
  agents: Schema.Array(Schema.String),
}).annotate({
  identifier: "AgentCoverage",
  title: "Agent Coverage",
  description:
    "Configured agents for which a settled unit observed a retained materialization; native runtime availability is reported separately.",
});

const LastWriteSchema = Schema.Literals(["matches", "modified", "unrecorded"]).annotate({
  identifier: "LastWrite",
  title: "Last Write Comparison",
  description:
    "How the bytes a planned rewrite or removal replaces compare with what AXM last recorded writing: `matches` (unchanged since), `modified` (edited since AXM last wrote it), or `unrecorded` (AXM has no record of writing it). Informational; never currency.",
});

const StepArtifactTargetSchema = Schema.Struct({
  path: Schema.String,
  change: ArtifactChangeSchema,
  agentIds: Schema.optional(Schema.Array(Schema.String)),
  unitId: Schema.optional(Schema.String),
  owner: Schema.optional(Schema.String),
  entryName: Schema.optional(Schema.String),
  lastWrite: Schema.optional(LastWriteSchema),
}).annotate({
  identifier: "StepArtifactTarget",
  title: "Plan Step Artifact Target",
  description: "One materialized target surface for a plan step artifact.",
});

const StepArtifactSourceSchema = Schema.Struct({
  type: Schema.String,
  origin: Schema.String,
  ref: Schema.optional(Schema.String),
  directory: Schema.optional(Schema.String),
  gitTreeHash: Schema.optional(Schema.String),
}).annotate({
  identifier: "StepArtifactSource",
  title: "Plan Step Artifact Source",
  description: "Optional source metadata describing where the artifact came from.",
});

const StepManagedRegionSchema = Schema.Struct({
  unitId: Schema.String,
  path: Schema.String,
  owner: Schema.String,
  lastWrite: Schema.optional(LastWriteSchema),
}).annotate({
  identifier: "StepManagedRegion",
  title: "Plan Step Managed Region",
  description: "One managed-region ownership unit and its owner from the desired graph.",
});

const StepArtifactReferenceSchema = Schema.Struct({
  path: Schema.String,
  state: Schema.Literals(["retained", "absent", "unknown"]),
  reason: Schema.String,
  unitId: Schema.optional(Schema.String),
  owner: Schema.optional(Schema.String),
});

const SourceSwitchEndpointSchema = Schema.Struct({
  family: Schema.Literals(["registry", "git", "path", "http", "package"] as const),
  locator: Schema.String,
  resolution: Schema.String,
  treeIntegrity: Schema.String,
});

const PackMemberSourceSwitchEndpointSchema = Schema.Struct({
  family: Schema.Literals(["registry", "git", "path", "http", "package", "workspace"] as const),
  locator: Schema.String,
  resolution: Schema.String,
});

const PackMemberSourceSwitchEvidenceSchema = Schema.Struct({
  member: Schema.String,
  disposition: Schema.Literals([
    "added",
    "removed",
    "retained",
    "source-changed",
    "version-changed",
    "unchanged",
  ] as const),
  before: Schema.optional(PackMemberSourceSwitchEndpointSchema),
  after: Schema.optional(PackMemberSourceSwitchEndpointSchema),
});

const SourceSwitchEvidenceSchema = Schema.Struct({
  before: SourceSwitchEndpointSchema,
  after: SourceSwitchEndpointSchema,
  content: Schema.Literals(["equivalent", "changed"] as const),
  dependencies: Schema.Struct({
    effect: Schema.Literals(["not-applicable", "unchanged", "changed"] as const),
    added: Schema.Array(Schema.String),
    removed: Schema.Array(Schema.String),
    changed: Schema.Array(Schema.String),
  }),
  managedOutputs: Schema.Struct({
    effect: Schema.Literal("reconcile"),
    detail: Schema.String,
  }),
  guarantees: Schema.Struct({
    gained: Schema.Array(Schema.String),
    lost: Schema.Array(Schema.String),
  }),
  packMembers: Schema.optional(Schema.Array(PackMemberSourceSwitchEvidenceSchema)),
});

const updateScope =
  "For updates, unchanged refers only to the selected resolution and intent. It does not certify installed content or agent outputs.";

const StepArtifactCoreSchema = Schema.Struct({
  embedded: Schema.optional(
    Schema.Array(
      Schema.Struct({
        purl: Schema.String,
        key: Schema.String,
        path: Schema.String,
        retained: Schema.String,
        entries: Schema.Number,
        bytes: Schema.Number,
        previous: Schema.optional(Schema.String),
        content: Schema.Literals(["changed", "unchanged", "new"]),
      }),
    ),
  ),
  executionChanges: Schema.optional(Schema.Array(ExecutionChangeSchema)),
  nativeLocationRefs: Schema.optional(Schema.Array(NativeLocationReferenceSchema)),
  path: Schema.optional(Schema.String),
  scope: Schema.Literals(["project", "user"] as const),
  agents: Schema.optional(Schema.Array(Schema.String)),
  version: Schema.optional(Schema.String),
  change: ArtifactChangeSchema.annotate({
    description: `Proposed or applied change. ${updateScope}`,
  }),
  mechanism: Schema.optional(ArtifactMechanismSchema),
  previousVersion: Schema.optional(Schema.String),
  fileCount: Schema.optional(Schema.Number),
  targets: Schema.optional(Schema.Array(StepArtifactTargetSchema)),
  references: Schema.optional(Schema.Array(StepArtifactReferenceSchema)),
  agentOutputStatuses: Schema.optional(Schema.Array(AgentOutputStatusSchema)),
  source: Schema.optional(StepArtifactSourceSchema),
  managedRegions: Schema.optional(Schema.Array(StepManagedRegionSchema)),
  packMembership: Schema.optional(PackMembershipDeltaSchema),
  packWithdrawal: Schema.optional(PackWithdrawalSchema),
  retainedByPacks: Schema.optional(Schema.Array(Schema.String)),
  registryLifecycle: Schema.optional(
    Schema.Struct({
      archival: Schema.optional(ArchivalViewSchema),
      deprecation: Schema.optional(DeprecationViewSchema),
    }),
  ),
  sourceSwitch: Schema.optional(SourceSwitchEvidenceSchema),
  changelog: Schema.optional(
    Schema.Struct({
      path: Schema.String,
      versions: Schema.Array(Schema.String),
    }).annotate({
      description:
        "After an applied update, the installed package's root CHANGELOG.md and the versions after previousVersion, up to and including version, that have entries there, in the file's order. versions is empty when none does. Entry text is never included.",
    }),
  ),
});
interface StepArtifact extends Schema.Schema.Type<typeof StepArtifactCoreSchema> {
  readonly members?:
    | ReadonlyArray<{
        readonly id: string;
        readonly changed: boolean;
        readonly artifact: StepArtifact;
      }>
    | undefined;
}
type StepArtifactCoreEncoded = typeof StepArtifactCoreSchema.Encoded;
interface StepArtifactEncoded extends StepArtifactCoreEncoded {
  readonly members?:
    | ReadonlyArray<{
        readonly id: string;
        readonly changed: boolean;
        readonly artifact: StepArtifactEncoded;
      }>
    | undefined;
}
const StepArtifactSchema: Schema.Codec<StepArtifact, StepArtifactEncoded> = Schema.Struct({
  ...StepArtifactCoreSchema.fields,
  members: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        changed: Schema.Boolean,
        artifact: Schema.suspend(() => StepArtifactSchema),
      }),
    ),
  ),
}).annotate({
  identifier: "StepArtifact",
  title: "Plan Step Artifact",
  description: "Optional artifact metadata describing what changed and where.",
});

const OperationFailureSchema = Schema.Struct({
  code: ErrorCodeSchema,
  title: Schema.optional(Schema.String),
  message: Schema.String,
  problem: Schema.optional(FailureProblemSchema),
  metadata: Schema.optional(FailureMetadataSchema),
  retryable: Schema.optional(Schema.Boolean),
  causes: Schema.optional(Schema.Array(SerializedErrorCauseSchema)),
}).annotate({
  identifier: "OperationFailure",
  title: "Operation Failure",
  description: "Typed failure cause for an operation or unit that failed.",
});

const OperationBlockSchema = Schema.Struct({
  class: BlockingClassSchema,
  subject: Schema.String,
  phase: OperationPhaseSchema,
  detail: Schema.String,
  causeCode: Schema.optional(ErrorCodeSchema),
  reference: Schema.optional(Schema.String),
  escape: Schema.optional(SuggestedActionSchema),
}).annotate({
  identifier: "OperationBlock",
  title: "Operation Block",
  description:
    "A typed blocking condition: reason class, blocked subject, phase, and the escape that resolves it.",
});

const UnitSchema = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  transitions: Schema.optional(Schema.Array(MaterializationTransitionSchema)),
  proposal: Schema.optional(ProposedChangeSchema),
  state: UnitStateSchema.annotate({ description: `Unit state. ${updateScope}` }),
  disposition: Schema.optional(UnitDispositionSchema),
  blocking: Schema.optional(OperationBlockSchema),
  message: Schema.optional(Schema.String),
  warnings: Schema.optional(Schema.Array(Schema.String)),
  code: Schema.optional(Schema.String),
  error: Schema.optional(OperationFailureSchema),
  artifact: Schema.optional(StepArtifactSchema),
  agentOutputStatuses: Schema.optional(Schema.Array(AgentOutputStatusSchema)),
  registryLifecycle: Schema.optional(
    Schema.Struct({
      archival: Schema.optional(ArchivalViewSchema),
      deprecation: Schema.optional(DeprecationViewSchema),
    }),
  ),
  links: Schema.optional(
    Schema.Struct({
      html: Schema.String,
    }),
  ),
}).annotate({
  identifier: "Unit",
  title: "Operation Unit",
  description: "The result for one unit of work, including its final state.",
});
type Unit = typeof UnitSchema.Type;

const UnitCountsSchema = Schema.Struct({
  total: Schema.Number,
  planned: Schema.Number,
  ready: Schema.Number,
  committed: Schema.Number,
  unchanged: Schema.Number,
  failed: Schema.Number,
  rolledBack: Schema.Number,
  blocked: Schema.Number,
  skipped: Schema.Number,
  cancelled: Schema.Number,
  interrupted: Schema.Number,
  warnings: Schema.Number,
}).annotate({
  identifier: "UnitCounts",
  title: "Unit Counts",
  description: `Unit states sum to total. Warnings count annotations. ${updateScope}`,
});

const OperationAtomicitySchema = Schema.Struct({
  declared: AtomicityClassSchema,
  applied: AtomicityClassSchema,
}).annotate({
  identifier: "OperationAtomicity",
  title: "Operation Atomicity",
  description: "The atomicity class the operation declared and the class that actually applied.",
});

const OperationInterruptionSchema = Schema.Struct({
  signal: Schema.Literals(["SIGINT", "SIGTERM"] as const),
  disposition: UnitDispositionSchema,
}).annotate({
  identifier: "OperationInterruption",
  title: "Operation Interruption",
  description: "External termination and the durable-state disposition it left.",
});

const FootprintEntrySchema = Schema.Struct({
  path: Schema.String,
  change: Schema.Literals(["created", "modified", "removed", "restored"] as const),
}).annotate({
  identifier: "FootprintEntry",
  title: "Footprint Entry",
  description: "One observed durable change or restoration.",
});

const OperationRecoverySchema = Schema.Struct({
  retained: Schema.Array(Schema.String),
  entries: Schema.Array(
    Schema.Struct({
      originalPath: Schema.String,
      recoveryPath: Schema.String,
      kind: Schema.Literals(["retired-entry", "snapshot"]),
    }),
  ),
  snapshotDir: Schema.optional(Schema.String),
  actions: Schema.Array(SuggestedActionSchema),
}).annotate({
  identifier: "OperationRecovery",
  title: "Operation Recovery",
  description:
    "Machine-readable recovery content: retained durable state, preserved pre-change snapshots, and resolving actions. Never blocks a later invocation.",
});

const TargetedUpdateEffectSchema = Schema.Literals(["unchanged", "may-update"] as const);
const TargetedUpdateContextSchema = Schema.Struct({
  target: Schema.Struct({
    type: CatalogExtensionTypeSchema,
    name: Schema.String,
    fqn: Schema.String,
  }),
  ownership: Schema.Literals(["absent", "direct-only", "pack-only", "combined"] as const),
  activation: Schema.Literals(["enabled", "disabled"] as const),
  authority: Schema.Literals(["direct", "pack-aware", "blocked"] as const),
  direct: Schema.optional(
    Schema.Struct({
      source: Schema.Literals([
        "bundled",
        "inline",
        "registry",
        "workspace",
        "git",
        "http",
        "package",
        "path",
      ] as const),
      enabled: Schema.Boolean,
      constraint: Schema.optional(Schema.String),
    }),
  ),
  packs: Schema.Array(
    Schema.Struct({
      fqn: Schema.String,
      configuredName: Schema.optional(Schema.String),
      source: Schema.Literals(["registry", "workspace", "git", "http", "package", "path"] as const),
      memberSource: Schema.Literals([
        "registry",
        "workspace",
        "git",
        "http",
        "package",
        "path",
        "unresolved",
      ] as const),
      constraint: Schema.String,
      enabled: Schema.Boolean,
    }),
  ),
  effectiveConstraint: Schema.optional(Schema.String),
  memberClosure: Schema.Array(
    Schema.Struct({
      type: CatalogExtensionTypeSchema,
      name: Schema.String,
      fqn: Schema.String,
    }),
  ),
  effects: Schema.Struct({
    settings: TargetedUpdateEffectSchema,
    acceptedResolution: TargetedUpdateEffectSchema,
    canonical: TargetedUpdateEffectSchema,
    managedOutputs: TargetedUpdateEffectSchema,
    packRoot: TargetedUpdateEffectSchema,
    packManifest: TargetedUpdateEffectSchema,
  }),
  relevantProblems: Schema.Array(Schema.String),
  blocker: Schema.optional(
    Schema.Literals([
      "not-desired",
      "disabled",
      "pack-owned-constraint",
      "incomplete-graph",
      "constraint-conflict",
      "bundled-source",
      "source-authority",
      "stale-plan",
    ] as const),
  ),
}).annotate({
  identifier: "TargetedUpdateContext",
  title: "Targeted Update Context",
  description: "Sanitized ownership, authority, constraint, closure, and state-effect facts.",
});

export const PlanResultSchema = Schema.Struct({
  contract: Schema.Literal(PLAN_RESULT_CONTRACT),
  outcome: OperationOutcomeSchema,
  mode: Schema.Literals(["preview", "apply"] as const),
  planName: Schema.String,
  planDescription: Schema.optional(Schema.String),
  candidateId: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  atomicity: OperationAtomicitySchema,
  blocking: Schema.optional(OperationBlockSchema),
  failure: Schema.optional(OperationFailureSchema),
  interruption: Schema.optional(OperationInterruptionSchema),
  divergence: Schema.optional(Schema.Boolean),
  counts: UnitCountsSchema,
  changedMemberCount: Schema.Number.annotate({
    description:
      "Distinct additional extension members proposed or committed, outside the top-level unit counts.",
  }),
  proposalCounts: Schema.optional(
    Schema.Struct({
      created: Schema.Number,
      updated: Schema.Number,
      removed: Schema.Number,
      unchanged: Schema.Number,
      skipped: Schema.Number,
      notApplicable: Schema.Number,
      unknown: Schema.Number,
      changing: Schema.Number,
    }).annotate({
      identifier: "ProposalCounts",
      description:
        "Ready preview units by proposed change. Changing sums created, updated and removed.",
    }),
  ),
  units: Schema.Array(UnitSchema),
  nativeLocations: Schema.Array(NativeLocationRecordSchema),
  nativeReaderDeclarations: Schema.Array(NativeReaderDeclarationSchema),
  nativeLocationCounts: Schema.Struct({
    units: Schema.Number,
    physicalLocations: Schema.Number,
    configuredConsumers: Schema.Number,
    changed: Schema.Number,
    retained: Schema.Number,
    blocked: Schema.Number,
    unverified: Schema.Number,
  }),
  footprint: Schema.optional(Schema.Array(FootprintEntrySchema)),
  recovery: Schema.optional(OperationRecoverySchema),
  ...ReleaseAgeResultSchema.fields,
  adoptions: Schema.optional(
    Schema.Struct({
      adopted: Schema.Number,
      skipped: Schema.Number,
      conflicting: Schema.Number,
    }),
  ),
  preconditions: Schema.optional(Schema.Array(OperationPreconditionSchema)),
  riskConditions: Schema.optional(Schema.Array(PlanRiskConditionSchema)),
  agentCoverage: Schema.optional(AgentCoverageSchema),
  targetedUpdate: Schema.optional(TargetedUpdateContextSchema),
}).annotate({
  identifier: "PlanResult",
  title: "Plan Result",
  description:
    "Plan outcome, blocking conditions, atomicity, counts and units ordered by identity.",
});
export type PlanResult = typeof PlanResultSchema.Type;

/** The envelope reports mode and outcome from the settled operation. */
export const PlanPayloadSchema = projectResultSchema(
  PlanResultSchema,
  Struct.omit(["mode", "outcome"]),
);

// -----------------------------------------------------------------------------
// Projection
// -----------------------------------------------------------------------------

export interface PlanResultOptions {
  readonly workspace?: WorkspaceScoping;
  readonly verbose?: boolean;
  readonly debug?: boolean;
  readonly message?: string;
  readonly adoptions?: {
    readonly adopted: number;
    readonly skipped: number;
    readonly conflicting: number;
  };
  readonly targetedUpdate?: TargetedUpdatePublicContext;
}

const nativeLocationForJson = (location: NativeLocationOutcome): NativeLocationOutcome => ({
  ...location,
  address: { ...location.address, path: redactCredentialText(location.address.path) },
  aliases: location.aliases.map((path) => redactCredentialText(path)),
  ...(location.reason === undefined ? {} : { reason: redactCredentialText(location.reason) }),
  availability: location.availability.map((availability) => ({
    ...availability,
    ...(availability.reason === undefined
      ? {}
      : { reason: redactCredentialText(availability.reason) }),
  })),
});

const artifactForJson = (
  artifact: JobStepArtifact,
  options: PlanResultOptions,
  native: ReturnType<typeof createNativeLocationTable>,
  unit: UnitResult<unknown>,
  mode: OperationResult<unknown>["mode"],
): StepArtifact => {
  const {
    targets,
    source,
    sourceSwitch,
    managedRegions,
    references,
    nativeLocations,
    retainedMemberOrigins: _retainedMemberOrigins,
    members,
    ...base
  } = artifact;
  const sanitizedBase = {
    ...base,
    ...(nativeLocations === undefined
      ? {}
      : {
          nativeLocationRefs: native.add(
            settledUnitNativeLocations({ ...unit, artifact }, mode).map(nativeLocationForJson),
            mode === "preview" ? "proposal" : "settlement",
          ),
        }),
    ...(members === undefined
      ? {}
      : {
          members: members.map((member) => ({
            id: member.id,
            changed: member.changed,
            artifact: artifactForJson(member.artifact, options, native, unit, mode),
          })),
        }),
    ...(sourceSwitch === undefined
      ? {}
      : {
          sourceSwitch: {
            ...sourceSwitch,
            before: {
              ...sourceSwitch.before,
              locator: redactCredentialText(sourceSwitch.before.locator),
            },
            after: {
              ...sourceSwitch.after,
              locator: redactCredentialText(sourceSwitch.after.locator),
            },
            ...(sourceSwitch.packMembers === undefined
              ? {}
              : {
                  packMembers: sourceSwitch.packMembers.map((member) => ({
                    ...member,
                    ...(member.before === undefined
                      ? {}
                      : {
                          before: {
                            ...member.before,
                            locator: redactCredentialText(member.before.locator),
                          },
                        }),
                    ...(member.after === undefined
                      ? {}
                      : {
                          after: {
                            ...member.after,
                            locator: redactCredentialText(member.after.locator),
                          },
                        }),
                  })),
                }),
          },
        }),
    ...(references === undefined
      ? {}
      : {
          references: references.map((reference) => ({
            ...reference,
            path: redactCredentialText(reference.path),
            reason: redactCredentialText(reference.reason),
          })),
        }),
    ...(base.path === undefined ? {} : { path: redactCredentialText(base.path) }),
    ...(managedRegions === undefined
      ? {}
      : {
          managedRegions: managedRegions.map((region) => ({
            ...region,
            path: redactCredentialText(region.path),
          })),
        }),
  };
  const sanitizedSource =
    source === undefined
      ? undefined
      : {
          type: source.type,
          origin: redactCredentialText(source.origin),
          ...(source.ref === undefined ? {} : { ref: redactCredentialText(source.ref) }),
          ...(source.directory === undefined
            ? {}
            : { directory: redactCredentialText(source.directory) }),
          ...(source.gitTreeHash === undefined ? {} : { gitTreeHash: source.gitTreeHash }),
        };
  const rest =
    sanitizedSource !== undefined ? { ...sanitizedBase, source: sanitizedSource } : sanitizedBase;
  if (targets === undefined) return rest;
  const additionalTargets = artifact.targets?.filter(
    (target) => target.path !== artifact.path || target.unitId !== undefined,
  );
  return additionalTargets === undefined || additionalTargets.length === 0
    ? rest
    : {
        ...rest,
        targets: additionalTargets.map((target) => ({
          ...target,
          path: redactCredentialText(target.path),
        })),
      };
};

/**
 * What a failure states as machine output carries it: its code, its redacted
 * sentence and title, the structured problem, redacted request evidence,
 * retryability, and — at verbose and debug levels — its cause chain. The
 * exact credentials its evidence carries under sensitive keys are erased from
 * every sentence, with the one policy every machine document applies.
 */
const failureForJson = (failure: StepFailure, options: PlanResultOptions) => {
  const secrets = collectSensitiveStrings(failure.metadata);
  const causes =
    options.verbose === true || options.debug === true
      ? serializeErrorCauseChain(failure.cause, { debug: options.debug === true, secrets })
      : [];
  return {
    code: failure.category,
    message: redactCredentialText(failure.detail, { secrets }),
    title: redactCredentialText(failure.title ?? defaultTitleFor(failure.category), { secrets }),
    ...(failure.problem === undefined ? {} : { problem: failure.problem }),
    ...(failure.metadata === undefined
      ? {}
      : { metadata: redactAppErrorMetadata(failure.metadata, secrets) }),
    ...(failure.retryable === undefined ? {} : { retryable: failure.retryable }),
    ...(causes.length > 0 ? { causes } : {}),
  };
};

const unitForJson = (
  unit: UnitResult<unknown>,
  options: PlanResultOptions,
  mode: OperationResult<unknown>["mode"],
  native: ReturnType<typeof createNativeLocationTable>,
): Unit => {
  const includeErrorDetails = options.verbose === true || options.debug === true;
  const secrets = collectSensitiveStrings(unit.error?.metadata);
  return {
    id: unit.id,
    label: redactCredentialText(unit.label),
    ...(unit.transitions === undefined
      ? {}
      : {
          transitions: unit.transitions.map((transition) => ({
            ...transition,
            previous:
              transition.previous === null
                ? null
                : {
                    ...transition.previous,
                    source: {
                      ...transition.previous.source,
                      identity: redactCredentialText(transition.previous.source.identity),
                      locator: redactCredentialText(transition.previous.source.locator),
                    },
                  },
            proposed: {
              ...transition.proposed,
              source: {
                ...transition.proposed.source,
                identity: redactCredentialText(transition.proposed.source.identity),
                locator: redactCredentialText(transition.proposed.source.locator),
              },
            },
          })),
        }),
    state: unit.state,
    ...(unit.proposal === undefined ? {} : { proposal: unit.proposal }),
    ...(unit.disposition === undefined ? {} : { disposition: unit.disposition }),
    ...(unit.blocking === undefined
      ? {}
      : {
          blocking: {
            ...unit.blocking,
            detail: redactCredentialText(unit.blocking.detail, { secrets }),
            ...(unit.blocking.escape === undefined
              ? {}
              : {
                  escape: redactSuggestedAction(
                    suggestionForWorkspace(unit.blocking.escape, options.workspace),
                    secrets,
                  ),
                }),
          },
        }),
    ...(unit.message === undefined || unit.message.length === 0
      ? {}
      : { message: redactCredentialText(unit.message, { secrets }) }),
    ...(unit.warnings === undefined || unit.warnings.length === 0
      ? {}
      : {
          warnings: unit.warnings.map((warning) =>
            redactCredentialText(warningText(warning), { secrets }),
          ),
        }),
    ...(unit.error === undefined ? {} : { code: unit.error.category }),
    ...(unit.error !== undefined && includeErrorDetails
      ? { error: failureForJson(unit.error, options) }
      : {}),
    ...(unit.artifact === undefined
      ? {}
      : {
          artifact: artifactForJson(unit.artifact, options, native, unit, mode),
        }),
    ...(unit.agentOutputStatuses === undefined
      ? {}
      : { agentOutputStatuses: unit.agentOutputStatuses }),
    ...(unit.registryLifecycle === undefined ? {} : { registryLifecycle: unit.registryLifecycle }),
    ...(unit.links === undefined ? {} : { links: { html: redactCredentialText(unit.links.html) } }),
  };
};

export const toPlanResult = (
  operationResult: OperationResult<unknown>,
  options: PlanResultOptions = {},
): PlanResult => {
  const outcome = deriveOperationOutcome(operationResult);
  const counts = countUnitStates(operationResult.units);
  const native = createNativeLocationTable();
  const units = unitsByStableIdentity(operationResult.units).map((unit) =>
    unitForJson(unit, options, operationResult.mode, native),
  );
  const nativeLocations = operationNativeLocations(operationResult).map(nativeLocationForJson);
  const description = Option.getOrUndefined(operationResult.description);
  const coverage =
    outcome === "applied" || outcome === "no-op"
      ? operationAgentCoverage(operationResult)
      : undefined;
  return {
    contract: PLAN_RESULT_CONTRACT,
    outcome,
    mode: operationResult.mode,
    planName: operationResult.name,
    ...(description === undefined ? {} : { planDescription: description }),
    ...(operationResult.candidateId === undefined
      ? {}
      : { candidateId: operationResult.candidateId }),
    ...(options.message === undefined ? {} : { message: options.message }),
    atomicity: operationResult.atomicity,
    ...(operationResult.blocking === undefined
      ? {}
      : {
          blocking: {
            ...operationResult.blocking,
            detail: redactCredentialText(operationResult.blocking.detail),
            ...(operationResult.blocking.escape === undefined
              ? {}
              : {
                  escape: redactSuggestedAction(
                    suggestionForWorkspace(operationResult.blocking.escape, options.workspace),
                  ),
                }),
          },
        }),
    ...(operationResult.failure === undefined
      ? {}
      : { failure: failureForJson(operationResult.failure, options) }),
    ...(operationResult.interruption === undefined
      ? {}
      : { interruption: operationResult.interruption }),
    ...(operationResult.divergence === undefined ? {} : { divergence: operationResult.divergence }),
    counts,
    changedMemberCount: changedMemberCount(
      operationResult.units,
      operationResult.mode === "preview" ? "proposed" : "committed",
    ),
    ...(operationResult.mode === "preview"
      ? { proposalCounts: summarizeProposals(operationResult.units) }
      : {}),
    units,
    nativeLocations: native.records(),
    nativeReaderDeclarations: native.readerDeclarations(),
    nativeLocationCounts: {
      units: nativeLocations.length,
      physicalLocations: new Set(
        nativeLocations.map((location) => JSON.stringify([location.scope, location.address.path])),
      ).size,
      configuredConsumers: new Set(
        nativeLocations.flatMap((location) => location.configuredConsumers),
      ).size,
      changed: nativeLocations.filter(isNativeMutation).length,
      retained: nativeLocations.filter((location) => location.state === "retained").length,
      blocked: nativeLocations.filter((location) => location.state === "blocked").length,
      unverified: nativeLocations.filter((location) => location.state === "unverified").length,
    },
    ...(operationResult.footprint === undefined
      ? {}
      : {
          footprint: operationResult.footprint.map((entry) => ({
            ...entry,
            path: redactCredentialText(entry.path),
          })),
        }),
    ...(operationResult.recovery === undefined
      ? {}
      : {
          recovery: {
            ...operationResult.recovery,
            actions: operationResult.recovery.actions.map((action) =>
              redactSuggestedAction(suggestionForWorkspace(action, options.workspace)),
            ),
            retained: operationResult.recovery.retained.map((path) => redactCredentialText(path)),
            entries: operationResult.recovery.entries.map((entry) => ({
              ...entry,
              originalPath: redactCredentialText(entry.originalPath),
              recoveryPath: redactCredentialText(entry.recoveryPath),
            })),
          },
        }),
    ...releaseAgeResultFields(operationResult),
    ...(options.adoptions === undefined ? {} : { adoptions: options.adoptions }),
    ...(operationResult.preconditions === undefined
      ? {}
      : { preconditions: operationResult.preconditions }),
    ...(operationResult.riskConditions === undefined
      ? {}
      : { riskConditions: operationResult.riskConditions }),
    ...(coverage === undefined ? {} : { agentCoverage: coverage }),
    ...(options.targetedUpdate === undefined ? {} : { targetedUpdate: options.targetedUpdate }),
  };
};

interface OperationContext {
  readonly subjectType?: SubjectType;
  readonly sourceKind?: SourceKind;
}

/** Telemetry completion summary projected from the same result. */
export const operationResultSummary = (
  operationResult: OperationResult<unknown>,
  context: OperationContext = {},
): CommandOutcomeSummary => {
  const outcome = deriveOperationOutcome(operationResult);
  const counts = countUnitStates(operationResult.units);
  return {
    outcome,
    ...(context.subjectType !== undefined ? { subjectType: context.subjectType } : {}),
    ...(context.sourceKind !== undefined ? { sourceKind: context.sourceKind } : {}),
    ...(counts.committed > 0 ? { appliedCount: counts.committed } : {}),
    ...(counts.failed > 0 ? { failedCount: counts.failed } : {}),
    ...(counts.blocked > 0 ? { blockedCount: counts.blocked } : {}),
  };
};

/**
 * Whether re-running the emitting command could change what these units did.
 * The kernel decides per failure, from the producer's own verdict or its
 * category; this only asks whether any unsettled unit's failure admits one.
 */
export const retryCanHelp = (units: ReadonlyArray<UnitResult<unknown>>): boolean =>
  units.some((unit) => unit.error !== undefined && stepFailureRetryCanHelp(unit.error));

// -----------------------------------------------------------------------------
// The emit boundary
// -----------------------------------------------------------------------------

/**
 * What actually happened, for an adapter deciding what to offer next. Only the
 * adapter knows how its own routes are spelled, and only the result knows
 * which units are still waiting to be acted on, so the two meet here.
 */
export interface OperationRecoveryContext {
  readonly outcome: OperationOutcome;
  /** The units that did not settle as planned, in ledger order. */
  readonly unsettled: ReadonlyArray<UnitResult<unknown>>;
}

/**
 * The actions a command offers next: a fixed list where the command offers the
 * same thing however it settles, or a function of the outcome where it does
 * not.
 */
export type OperationSuggestions =
  | ReadonlyArray<FailureSuggestedAction>
  | ((context: OperationRecoveryContext) => ReadonlyArray<FailureSuggestedAction>);

export interface EmitOperationResultOptions {
  readonly deferLifecycle?: boolean;
  readonly context?: OperationContext;
  /**
   * The invocation that produced this result, as a recovery line replays
   * it. A condition the operation reports names its recovery through this
   * value; an operation with no invocation to replay, such as an interrupted
   * one, leaves it out.
   */
  readonly recovery?: CommandInvocation;
  readonly suggestions?: OperationSuggestions;
  /** Overrides the derived human headline and is carried in the document. */
  readonly message?: string;
  /** Supplemental guidance that leaves the operation's verdict intact. */
  readonly note?: string;
  readonly adoptions?: {
    readonly adopted: number;
    readonly skipped: number;
    readonly conflicting: number;
  };
  readonly targetedUpdate?: TargetedUpdatePublicContext;
}

/**
 * The recoveries a settled operation states for itself: the ones the kernel
 * lifted onto the operation, the actions its recovery content names, the
 * escape its block names, and every failure its units settled with.
 */
export interface SettledRecoveries {
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction>;
  readonly recovery?: ReadonlyArray<FailureSuggestedAction>;
  readonly escape?: FailureSuggestedAction;
  readonly failures: ReadonlyArray<{
    readonly suggestions?: ReadonlyArray<FailureSuggestedAction> | undefined;
  }>;
}

/** What a result states for itself, read once for both channels. */
export const operationRecoveries = (
  operationResult: OperationResult<unknown>,
): SettledRecoveries => ({
  ...(operationResult.suggestions === undefined
    ? {}
    : { suggestions: operationResult.suggestions }),
  ...(operationResult.recovery === undefined ? {} : { recovery: operationResult.recovery.actions }),
  ...(operationResult.blocking?.escape === undefined
    ? {}
    : { escape: operationResult.blocking.escape }),
  failures: unsettledUnits(operationResult).flatMap((unit) =>
    unit.error === undefined ? [] : [unit.error],
  ),
});

const sameAction = (left: FailureSuggestedAction, right: FailureSuggestedAction): boolean =>
  left.description === right.description &&
  renderSuggestedAction(left).cmd === renderSuggestedAction(right).cmd &&
  left.url === right.url;

/**
 * The one `Next` list of a settled operation, for the machine envelope and the
 * human render alike: what the adapter offers for this outcome, then every
 * failed unit's own recovery (a reader of seven failures needs all of them),
 * then what the operation states for itself, its recovery actions, and the
 * escape its block names, and last the adapter's general suggestions, which
 * do not depend on the outcome and so never stand ahead of a recovery. Each
 * appears once. Scope is applied afterwards, at the emit boundary.
 */
export const operationNextActions = (
  settled: SettledRecoveries,
  offered: ReadonlyArray<FailureSuggestedAction>,
  general: ReadonlyArray<FailureSuggestedAction> = [],
): ReadonlyArray<FailureSuggestedAction> => {
  const combined = [
    ...offered,
    ...settled.failures.flatMap((failure) => failure.suggestions ?? []),
    ...(settled.suggestions ?? []),
    ...(settled.recovery ?? []),
    ...(settled.escape === undefined ? [] : [settled.escape]),
    ...general,
  ];
  return combined.filter(
    (suggestion, index) => combined.findIndex((other) => sameAction(other, suggestion)) === index,
  );
};

/**
 * What a preview that found changes offers first: the command it previewed,
 * without `--preview`. Where apply checks the staged files before replacing
 * installed ones, the action says so, because that check can still refuse.
 */
const applyPreviewedAction = (
  operationResult: OperationResult<unknown>,
  recovery: CommandInvocation,
): FailureSuggestedAction => ({
  description:
    operationResult.stagedPermissionCheck === true
      ? "Apply these changes; AXM checks the downloaded files first and stops if an update would grant new permissions"
      : "Apply these changes",
  invocation: {
    ...recovery,
    arguments: recovery.arguments.filter(
      (argument) => argument._tag !== "Switch" || argument.flag !== "--preview",
    ),
  },
});

/**
 * The `Next` list a settled operation emits for an adapter's suggestions. A
 * preview that found changes to apply offers to apply them first. An
 * adapter that derives its suggestions from the outcome offers ones that fit
 * it, ahead of everything else; a fixed list is general, so it follows the
 * recoveries, and a failure that changed nothing and names a recovery leaves
 * it out.
 */
export const settledNextActions = (
  operationResult: OperationResult<unknown>,
  outcome: OperationOutcome,
  suggestions: OperationSuggestions | undefined,
  recovery?: CommandInvocation,
): ReadonlyArray<FailureSuggestedAction> => {
  const recoveries = operationRecoveries(operationResult);
  const apply =
    outcome === "previewed" && recovery !== undefined && previewApplies(operationResult)
      ? [applyPreviewedAction(operationResult, recovery)]
      : [];
  const offered =
    typeof suggestions === "function"
      ? suggestions({ outcome, unsettled: unsettledUnits(operationResult) })
      : (suggestions ?? []);
  // Keep both output modes aligned before scope and directory flags are added.
  const relevant =
    outcome === "applied" || outcome === "no-op" || apply.length > 0
      ? offered.filter((action) => !sameAction(action, INSPECT_INSTALLED))
      : offered;
  if (typeof suggestions === "function")
    return operationNextActions(recoveries, [...apply, ...relevant]);
  const general =
    outcome === "failed" && operationNextActions(recoveries, []).length > 0 ? [] : relevant;
  return operationNextActions(recoveries, apply, general);
};

/**
 * Terminate a plan-family invocation: derive outcome and exit, record
 * completion semantics, emit the machine document, and project the human
 * render. Returns the derivations so callers can act on them without
 * re-deriving.
 */
export const emitOperationResult = (
  operationResult: OperationResult<unknown>,
  options?: EmitOperationResultOptions,
) =>
  Effect.gen(function* () {
    const verbosity = yield* Verbosity;
    const outcome = deriveOperationOutcome(operationResult);
    const exitCode = operationExitCode(operationResult, outcome);

    const next = settledNextActions(
      operationResult,
      outcome,
      options?.suggestions,
      options?.recovery,
    );
    const workspace = yield* currentWorkspaceScoping;
    const { scope, routes, directory } = workspace;
    // The title names the project a command acted in by its directory, so a
    // reader with several checkouts open sees which one changed.
    const project = yield* currentProjectName;
    // Paths under the user's home read from `~`, as a person types them.
    const home = yield* resolveUserHome().pipe(Effect.orElseSucceed(() => undefined));
    const suggestions =
      next.length === 0 ? undefined : suggestionsForScope(next, scope, routes, directory);

    const message = options?.message ?? options?.note;
    const result = toPlanResult(operationResult, {
      workspace,
      verbose: verbosity.isAtLeast("verbose"),
      debug: verbosity.level === "debug",
      ...(message === undefined ? {} : { message }),
      ...(options?.adoptions === undefined ? {} : { adoptions: options.adoptions }),
      ...(options?.targetedUpdate === undefined ? {} : { targetedUpdate: options.targetedUpdate }),
    });

    // The category a non-success settles with, for telemetry: the operation's
    // own failure, else the first failed unit's (so a partial outcome is
    // reported), else the category the exit code pairs with (a block).
    const failedUnit = operationResult.units.find((unit) => unit.error !== undefined);
    const failureCode =
      exitCode === ExitCode.Success || outcome === "interrupted"
        ? undefined
        : (result.failure?.code ?? failedUnit?.error?.category ?? appErrorCodeForExit(exitCode));
    yield* setCommandSemanticProperties({
      ...summarizeCommandOutcome(operationResultSummary(operationResult, options?.context)),
      ...(operationResult.blocking === undefined
        ? {}
        : { "cli.blocking_class": operationResult.blocking.class }),
      ...(failureCode === undefined ? {} : { "cli.error_code": failureCode }),
      ...(operationResult.candidateId === undefined
        ? {}
        : { "cli.candidate_id": operationResult.candidateId }),
    });
    const failure =
      failureCode === undefined
        ? undefined
        : ({
            code: failureCode,
            phase: "command",
            handled: true,
            ...(operationResult.failure?.diagnostic ??
              failedUnit?.error?.diagnostic ?? {
                kind:
                  operationResult.blocking === undefined
                    ? "diagnostic.unclassified"
                    : "operation.blocked",
                operation: "workspace.operation",
              }),
          } satisfies CommandSettlementFailure);
    const diagnostic =
      failure === undefined
        ? Option.none()
        : yield* prepareTerminalFailure(
            {
              ...failure,
              category: failure.code,
              errorClass: errorClassForAppErrorCode(failure.code),
            },
            [
              operationResult.failure,
              ...operationResult.units.flatMap((unit) =>
                unit.error === undefined ? [] : [unit.error],
              ),
            ],
            [
              operationResult.failure?.metadata,
              ...operationResult.units.map((unit) => unit.error?.metadata),
            ],
          );
    yield* emitResult(
      result,
      PlanPayloadSchema,
      () => {
        return operationDoc(operationResult, {
          deferLifecycle: options?.deferLifecycle === true,
          ...(options?.recovery ? { invocation: options.recovery } : {}),
          verbosity: verbosity.level,
          ...(suggestions === undefined ? {} : { suggestions }),
          workspace,
          ...(options?.message === undefined ? {} : { message: options.message }),
          callouts:
            options?.note === undefined || verbosity.level === "quiet"
              ? []
              : [conditionDoc({ tone: "info", title: options.note })],
          ...(project === undefined ? {} : { project }),
          ...(home === undefined ? {} : { home }),
        });
      },
      {
        ...(suggestions === undefined ? {} : { suggestions }),
        completion: {
          mode: operationResult.mode,
          outcome,
          exitCode,
          ...(failure === undefined ? {} : { failure }),
        },
        ...(Option.isSome(diagnostic) ? { diagnosticId: diagnostic.value.eventId } : {}),
      },
    );
    return { outcome, exitCode };
  });

/**
 * Terminate a plan-family invocation that planned nothing: an empty result
 * in the active lifecycle's mode whose outcome derives `no-op`, with the
 * stated message.
 */
export const emitNoOpOutcome = (args: {
  readonly context?: OperationContext;
  readonly planName: string;
  readonly planDescription?: string;
  readonly message: string;
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction>;
}) =>
  Effect.gen(function* () {
    const { mode } = yield* OperationLifecycle;
    if (mode === "query") {
      return yield* Effect.die(new Error("A query cannot emit a mutation plan result"));
    }
    return yield* emitOperationResult(
      makeOperationResult({
        name: args.planName,
        description:
          args.planDescription === undefined ? Option.none() : Option.some(args.planDescription),
        mode,
        atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
        units: [],
      }),
      {
        message: args.message,
        ...(args.context === undefined ? {} : { context: args.context }),
        ...(args.suggestions === undefined ? {} : { suggestions: args.suggestions }),
      },
    );
  });
