import { NativeEntryRemoval } from "../locations/index.js";
/**
 * Sync plan policy: recovery identities, aggregate-unit reconciliation steps
 * (knowledge discovery, managed hook projections, instruction files, stale
 * managed-projection cleanup, inline MCP servers and managed-entry pruning),
 * and the plan-assembly ordering that realizes desired state. The CLI keeps
 * argument parsing, confirmation, rendering, and plan execution.
 *
 * The application supplies a {@link StepFailureConversionService}: its boundary mapping
 * from typed failures to the kernel's `StepFailure`, so step categories and
 * details stay byte-identical with the boundary's own rendering.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  LOCKFILE_NAME,
  SETTINGS_FILENAME,
} from "@agentxm/extension-model/unstable/workspace-files";
import * as Effect from "effect/Effect";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import {
  HookManager,
  KnowledgeManager,
  RuleManager,
  type PreparedHookProjection,
  type RuleManagerService,
  type KnowledgeManagerService,
  type NativeProjectionOptions,
} from "../materialization/index.js";
import {
  CodingAgentRepository,
  captureAgentOutputAuthority,
  applyPlannedProjections,
  applyProjectionPlans,
  observeObservedPlans,
  observeProjectionPlans,
  makeProjectionInvariantFact,
  observeInstructionProjection,
  readInstructionRows,
  reconcileInstructionAliases,
  recordInstructionCopiesBeforeSourceWrite,
  projectionFactRequiresReconciliation,
  resolveInstructionsConfig,
  instructionReconciliationReadiness,
  instructionProjectionEffects,
  instructionProjectionRecordsRows,
  instructionProjectionNativeLocations,
  instructionProjectionIsCurrent,
  ProjectionOutputPosture,
  type ExpectedProjectionNames,
  type ProjectionInvariantFact,
} from "../projection/index.js";
import { syncInlineMcpServerToAgents, type NativeWriteAuthority } from "../agent-adapters/index.js";
import type { ManagerRequirements } from "../materialization/index.js";
import type { MaterializationStep, RecipeRequirements } from "./extensions/operations.js";
import {
  StepFailure,
  type JobStepArtifact,
  type JobStepArtifactTarget,
  type JobStepLastWrite,
  type JobStepManagedRegion,
  type JobStepResult,
  type OperationPresentation,
  type Plan,
  type PlannedJobStep,
  type ReleaseAgeOperationEvidence,
  OperationRefused,
} from "../operations/index.js";
import {
  protectWorkspacePath,
  type WorkspaceSnapshotError,
  type WorkspaceTransactionScope,
} from "../settlement/index.js";

import {
  runWorkspaceTransaction,
  type WorkspaceOperations,
  SettingsReader,
  acceptedLockedResolutionRef,
  formatDesiredIdentity,
  AcceptedResolutionWriter,
  DesiredStateReader,
  ConfiguredAgentOutcomesProvider,
  WorkspaceRecords,
  WorkspaceLocation,
  settingsDisplayPath,
  type LockfileReader,
  type WorkspaceLocationService,
  type DesiredStateGraph,
  type McpServerEntry,
  type WorkspaceSettingsReadFailure,
} from "../workspace-state/index.js";
import {
  buildReconciliationClosure,
  dependentStepGroups,
  retainedPackageKeysForStep,
} from "./closure.js";
import {
  captureNativeOutputRetention,
  captureNativeOutputRequirements,
  validateNativeOutputPostconditions,
} from "./native-output-postconditions.js";
import type {
  AgentOutputAuthority,
  AgentOutputInventory,
  NativeRetentionWitness,
} from "../projection/index.js";
import { reconcileAgentOutputs } from "./rendered-file-cleanup.js";
import { type WorkspaceSyncCleanupFailure, syncRefused } from "./errors.js";
import type { StepFailureConversionService } from "./step-failure-conversion.js";
import {
  combineNativeLocationOutcomes,
  isNativeMutation,
  nativeUnitKey,
  resolveNativeEntry,
  type NativeLocationOutcome,
} from "../locations/index.js";
import {
  desiredMcpSourceKey,
  desiredPackageKey,
  isSourcedDesiredExtension,
} from "../workspace-state/index.js";

export const SYNC_RECOVERY_IDS = {
  packManifestDivergence: "pack:manifest-divergence",
  extensionConstraintMismatch: "extension:constraint-mismatch",
  inlineMcpCollision: "mcp-server:inline",
  hookProjections: "hook:projections",
  instructionReconcile: "instruction:reconcile",
} as const;

/** Executable sync recovery and blocker identities covered by recovery conformance. */
export const syncRecoveryIdentifiers = [
  SYNC_RECOVERY_IDS.packManifestDivergence,
  SYNC_RECOVERY_IDS.extensionConstraintMismatch,
  SYNC_RECOVERY_IDS.inlineMcpCollision,
  SYNC_RECOVERY_IDS.hookProjections,
  SYNC_RECOVERY_IDS.instructionReconcile,
] as const;

export const SYNC_PLAN_NAME = "Sync workspace";
export const SYNC_PLAN_DESCRIPTION =
  "Workspace-wide materialization from settings and on-disk extension content";
export const SYNC_PRESENTATION: OperationPresentation = {
  verb: { imperative: "sync", past: "Synced", gerund: "Syncing" },
  subject: { singular: "workspace item", plural: "workspace items" },
};

/**
 * Services the feature's own plan steps require at execution time: the
 * workspace state ports and agent repository the selection reads, plus
 * everything a materialization manager and the transaction its closure opens
 * declare.
 */
export type SyncStepRequirements =
  | WorkspaceOperations
  | NativeEntryRemoval
  | ManagerRequirements
  | RecipeRequirements
  | SettingsReader
  | WorkspaceLocation
  | CodingAgentRepository
  | ConfiguredAgentOutcomesProvider
  | WorkspaceRecords;

// Deliberately duplicated from the CLI-destined renderer helper: a feature
// package may not depend on application presentation utilities, and this
// pluralizer is within the sanctioned duplication budget for small pure
// functions.
const count = (n: number, singular: string, plural?: string): string =>
  `${n} ${n === 1 ? singular : (plural ?? `${singular}s`)}`;

// -----------------------------------------------------------------------------
// Projection-fact queries
// -----------------------------------------------------------------------------

const projectionFactsNeedReconciliation = (
  facts: ReadonlyArray<ProjectionInvariantFact>,
): boolean => facts.some(projectionFactRequiresReconciliation);

const projectionDivergenceLabel = (
  label: string,
  facts: ReadonlyArray<ProjectionInvariantFact>,
): string => {
  const violations = facts.filter(projectionFactRequiresReconciliation);
  const statuses = Array.from(
    new Set(violations.map(({ observation }) => observation.status)),
  ).join(", ");
  return statuses.length === 0 ? label : `${label} (${statuses})`;
};

const managedRegionsForFacts = (
  facts: ReadonlyArray<ProjectionInvariantFact>,
): ReadonlyArray<JobStepManagedRegion> =>
  facts.flatMap(({ subject }) =>
    subject.owner === undefined
      ? []
      : [
          {
            unitId: subject.unitId,
            path: subject.path,
            owner: subject.owner,
            ...(subject.lastWrite === undefined ? {} : { lastWrite: subject.lastWrite }),
          },
        ],
  );

/** A shared output can expose retained contributors that need no acquisition step. */
const retainedProjectionExposure = Effect.fn("Sync.retainedProjectionExposure")(function* (
  types: ReadonlyArray<"hook" | "rule" | "knowledge">,
  facts: ReadonlyArray<ProjectionInvariantFact>,
  nativeLocations: ReadonlyArray<NativeLocationOutcome>,
  adapter: StepFailureConversionService,
  proposedRefs: ReadonlyArray<ExtensionRef> = [],
) {
  if (
    nativeLocations.length > 0 &&
    nativeLocations.every(
      (unit) =>
        (unit.state === "unchanged" || unit.state === "removed") &&
        (unit.ownership === "owned" || unit.ownership === "declared"),
    )
  )
    return { exposureRefs: [] };
  const result = yield* Effect.result(
    Effect.gen(function* () {
      const graph = yield* DesiredStateReader.graph;
      const contributors = new Set(facts.flatMap((fact) => fact.authority.contributors));
      const nodes = graph.nodes.filter(
        (node) =>
          node.enabled &&
          types.some((type) => node.type === type) &&
          (facts.length === 0 ||
            contributors.has(formatDesiredIdentity(node.identity)) ||
            ("fqn" in node.identity &&
              node.identity.fqn !== undefined &&
              contributors.has(node.identity.fqn))),
      );
      return yield* Effect.forEach(
        nodes.filter(
          (node) =>
            node.identity.authority !== "workspace" &&
            node.identity.authority !== "bundled" &&
            node.identity.authority !== "inline",
        ),
        (node) =>
          Effect.gen(function* () {
            const proposed = proposedRefs.find(
              (ref) => ref.type === node.type && extensionRefName(ref) === node.name,
            );
            if (proposed !== undefined) return proposed;
            const accepted = yield* acceptedLockedResolutionRef({
              type: node.type,
              name: node.name,
            });
            if (Option.isSome(accepted)) return accepted.value;
            return yield* new StepFailure({
              category: "conflict",
              detail: `The exact source for ${node.type} ${node.name} is unavailable; the shared native output cannot be rewritten.`,
            });
          }),
      );
    }),
  );
  return Result.isSuccess(result)
    ? { exposureRefs: result.success }
    : { readiness: "error" as const, errorMessage: adapter.toStepFailure(result.failure).detail };
});

/** Which comparison a reader most needs when one file holds several rewritten units. */
const LAST_WRITE_PRECEDENCE: ReadonlyArray<JobStepLastWrite> = [
  "modified",
  "unrecorded",
  "matches",
];

const strongestLastWrite = (
  values: ReadonlyArray<JobStepLastWrite | undefined>,
): JobStepLastWrite | undefined => LAST_WRITE_PRECEDENCE.find((value) => values.includes(value));

/** One file target per path a region rewrite touches, flagged when a region there was edited. */
const projectionFileTargets = (
  facts: ReadonlyArray<ProjectionInvariantFact>,
): ReadonlyArray<JobStepArtifactTarget> => {
  const byPath = new Map<string, Array<JobStepLastWrite | undefined>>();
  for (const { subject } of facts.filter(projectionFactRequiresReconciliation)) {
    const path = subject.path.split("#", 1)[0] ?? subject.path;
    byPath.set(path, [...(byPath.get(path) ?? []), subject.lastWrite]);
  }
  return [...byPath].map(([path, lastWrites]) => {
    const lastWrite = strongestLastWrite(lastWrites);
    return { path, change: "updated", ...(lastWrite === undefined ? {} : { lastWrite }) };
  });
};

/** The warnings a step reports after it replaced whole files edited since AXM last wrote them. */
const replacedModifiedWarnings = (
  targets: ReadonlyArray<JobStepArtifactTarget>,
): ReadonlyArray<string> =>
  targets
    .filter((target) => target.lastWrite === "modified" && target.change !== "removed")
    .map((target) => `Replaced ${target.path}, which was modified since AXM last wrote it`);

const warningsField = (
  warnings: ReadonlyArray<string>,
): { readonly warnings?: ReadonlyArray<string> } => (warnings.length === 0 ? {} : { warnings });

const mergeArtifactTargets = (targets: ReadonlyArray<JobStepArtifactTarget>) => {
  const byPath = new Map<string, JobStepArtifactTarget>();
  for (const target of targets) byPath.set(target.path, target);
  return [...byPath.values()].sort((left, right) => left.path.localeCompare(right.path));
};

// -----------------------------------------------------------------------------
// MCP-server projection steps
// -----------------------------------------------------------------------------

/**
 * Realize one inline server on every configured agent. Whether the write is
 * compatible, and what drifted, was decided when the plan was assembled;
 * shared-reader conflicts block the plan and drift facts arrive as
 * `inspectionWarnings`, so this step only writes.
 */
export const buildInlineMcpServerSyncOperation = ({
  name,
  entry,
  agentIds,
  inspectionWarnings,
  nativeLocations,
  location,
  adapter,
}: {
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly name: string;
  readonly entry: McpServerEntry;
  readonly agentIds: ReadonlyArray<string>;
  /** What the planning inspection found wrong, per agent. */
  readonly inspectionWarnings: ReadonlyArray<string>;
  readonly location: WorkspaceLocationService;
  readonly adapter: StepFailureConversionService;
}): PlannedJobStep<SyncStepRequirements> => ({
  key: `mcp-server:inline:${name}`,
  subjects: [{ type: "mcp-server", name }],
  label: `mcp-server ${name}`,
  readiness: "ready",
  artifact: {
    path: nativeLocations[0]?.address.path ?? name,
    scope: location.scope,
    change: nativeLocations.some(isNativeMutation) ? "updated" : "unchanged",
    nativeLocations,
  },
  run: Effect.gen(function* () {
    const batchOutcomes = yield* syncInlineMcpServerToAgents(agentIds, {
      nativeDirectoryInputs: location.nativeDirectoryInputs,
      workspaceRoot: location.baseDir,
      serverName: name,

      entry,
      scope: location.scope,
    });
    const outcomes = agentIds.flatMap((agentId, index) => {
      const outcome = batchOutcomes[index];
      return outcome === undefined ? [] : [{ agentId, outcome }];
    });
    const warningDetails = outcomes.flatMap(({ agentId, outcome }) => {
      if (outcome._tag === "success") {
        return (outcome.warnings ?? []).map((warning) => `${agentId}: ${warning}`);
      }
      return [`${agentId}: ${outcome.reason}`];
    });
    const warnings = [...inspectionWarnings, ...warningDetails];
    const nativeLocations = combineNativeLocationOutcomes(
      batchOutcomes.flatMap((outcome) =>
        "targets" in outcome
          ? (outcome.targets ?? []).flatMap((target) =>
              target.nativeLocation === undefined ? [] : [target.nativeLocation],
            )
          : [],
      ),
    );
    const firstNative = nativeLocations[0];
    return {
      result: "success",
      message:
        warnings.length === 0
          ? `Synced inline MCP server ${name}`
          : `Synced inline MCP server ${name} with ${count(warnings.length, "warning")}`,
      ...(warnings.length > 0 ? { warnings } : {}),
      ...(firstNative === undefined
        ? { disposition: "skipped" as const }
        : {
            artifact: {
              path: firstNative.address.path,
              scope: location.scope,
              change: nativeLocations.some(isNativeMutation)
                ? ("updated" as const)
                : ("unchanged" as const),
              nativeLocations,
            },
          }),
    } satisfies JobStepResult;
  }).pipe(Effect.mapError(adapter.toStepFailure)),
});

/**
 * Plan Knowledge reconciliation from the supplied observations or prepare it on demand.
 * Propagate settings failures and record projection refusals in the step.
 */
export const collectKnowledgeStep: (args: {
  readonly proposedRefs?: ReadonlyArray<ExtensionRef>;
  readonly nativeProjection?: NativeProjectionOptions;
  readonly adapter: StepFailureConversionService;
  readonly deferPreview?: boolean;
  readonly prepared?: Effect.Success<ReturnType<KnowledgeManagerService["prepareProjection"]>>;
  readonly facts?: ReadonlyArray<ProjectionInvariantFact>;
}) => Effect.Effect<
  Option.Option<PlannedJobStep<SyncStepRequirements>>,
  WorkspaceSettingsReadFailure,
  | SettingsReader
  | WorkspaceLocation
  | ManagerRequirements
  | WorkspaceOperations
  | WorkspaceTransactionScope
  | KnowledgeManager
> = Effect.fn("Sync.collectKnowledgeStep")(function* (args) {
  const manager = yield* KnowledgeManager;
  const settings = yield* SettingsReader;
  const location = yield* WorkspaceLocation;
  const instructions = yield* settings.instructionsConfig;
  const instructionFile = resolveInstructionsConfig(
    Option.isSome(instructions) && instructions.value !== false ? instructions.value : undefined,
  ).fileName;
  const preparedResult =
    args.prepared === undefined
      ? undefined
      : yield* Effect.result(observeProjectionPlans(args.prepared));
  if (preparedResult !== undefined && Result.isFailure(preparedResult)) {
    return Option.some<PlannedJobStep<SyncStepRequirements>>({
      key: "knowledge:discovery",
      label: "Knowledge discovery",
      readiness: "error",
      errorMessage: args.adapter.toStepFailure(preparedResult.failure).detail,
    });
  }
  const facts =
    preparedResult === undefined
      ? (args.facts ?? [])
      : preparedResult.success.map((unit) => makeProjectionInvariantFact(unit, location.scope));
  const previewResult =
    args.deferPreview === true
      ? undefined
      : yield* Effect.result(
          manager.sync({
            dryRun: true,
            ...(args.nativeProjection === undefined
              ? {}
              : { nativeProjection: args.nativeProjection }),
          }),
        );
  if (previewResult !== undefined && Result.isFailure(previewResult)) {
    return Option.some<PlannedJobStep<SyncStepRequirements>>({
      key: "knowledge:discovery",
      label: "Knowledge discovery",
      readiness: "error",
      errorMessage: args.adapter.toStepFailure(previewResult.failure).detail,
      artifact: {
        path: instructionFile,
        scope: location.scope,
        change: "unchanged",
        managedRegions: managedRegionsForFacts(facts),
      },
    });
  }
  const preview = previewResult === undefined ? undefined : previewResult.success;
  if (preview !== undefined && !preview.changed && preview.warnings.length === 0) {
    return Option.none<PlannedJobStep<SyncStepRequirements>>();
  }
  const details =
    preview?.artifacts
      .filter((artifact) => artifact.change !== "unchanged")
      .map(
        (artifact) =>
          `${artifact.change} ${artifact.path}${artifact.mechanism === undefined ? "" : ` (${artifact.mechanism})`}`,
      ) ?? [];
  const message = [...details, ...(preview?.warnings ?? [])].join("; ");
  const artifact = {
    path: instructionFile,
    scope: location.scope,
    change:
      (preview?.changed ?? projectionFactsNeedReconciliation(facts)) ? "updated" : "unchanged",
    managedRegions: managedRegionsForFacts(facts),
    nativeLocations: combineNativeLocationOutcomes([
      ...(preview?.nativeLocations ?? []),
      ...facts.flatMap((fact) => fact.observation.nativeLocations ?? []),
    ]),
  } satisfies JobStepArtifact;
  const exposure = yield* retainedProjectionExposure(
    ["knowledge"],
    facts,
    artifact.nativeLocations,
    args.adapter,
    args.proposedRefs,
  );
  if ("errorMessage" in exposure)
    return Option.some<PlannedJobStep<SyncStepRequirements>>({
      key: "knowledge:discovery",
      label: "Knowledge discovery",
      readiness: "error",
      errorMessage: exposure.errorMessage,
      artifact,
    });
  return Option.some({
    key: "knowledge:discovery",
    label: projectionDivergenceLabel("Knowledge discovery", facts),
    readiness: "ready",
    artifact,
    ...exposure,
    ...(message.length === 0 ? {} : { message }),
    run: manager
      .sync({
        dryRun: false,
        // The sync plan's instruction step follows this one and reconciles the
        // aliases once the Rules region is written too.
        nativeProjection: { ...args.nativeProjection, instructionAliases: "deferred" },
      })
      .pipe(
        Effect.flatMap((result) =>
          Effect.map(manager.aggregateProjectionObservation, (observation) => ({
            result,
            observation,
          })),
        ),
        Effect.mapError(args.adapter.toStepFailure),
        Effect.map(({ result, observation }): JobStepResult => {
          const mechanism = result.artifacts.find(
            (artifact) => artifact.mechanism !== undefined,
          )?.mechanism;
          return {
            result: "success",
            message: result.changed
              ? "Reconciled Knowledge discovery"
              : "Knowledge discovery already current",
            ...(result.warnings.length === 0 ? {} : { warnings: result.warnings }),
            artifact: {
              ...artifact,
              change: result.changed ? "updated" : "unchanged",
              ...(observation.nativeLocations === undefined
                ? {}
                : { nativeLocations: observation.nativeLocations }),
              ...(mechanism === undefined ? {} : { mechanism }),
              targets: result.artifacts.map((artifact) => ({
                path: artifact.path,
                change: artifact.change,
              })),
            },
          };
        }),
      ),
  } satisfies PlannedJobStep<SyncStepRequirements>);
});

/**
 * The stale-managed-projection cleanup step, or nothing when the sweep found
 * no owned residue. The failure channel is named: the cleanup sweep's own
 * union, not the expansion of every family that feeds it.
 *
 * The agents whose outputs stay are the workspace's materialization agents
 * unless the caller names the set itself: a membership change that removes
 * an agent reconciles against the membership the workspace holds once the
 * change settles, which is not yet what the repository reports.
 *
 * A caller that already derived the native output authority and inventoried
 * the agent outputs in the same read phase, against these expected names and
 * the materialization agents, may hand both over as `prepared`: the sweep's
 * dry run describes that inventory, and its run keeps that authority and
 * inventories live under the transition.
 */
export const collectCleanupPlan: (args: {
  readonly expectedNames: ExpectedProjectionNames;
  readonly prepared?: {
    readonly authority: AgentOutputAuthority;
    readonly inventory: AgentOutputInventory;
  };
  /** Sync attaches preservation checks to the actual writers of a shared file. */
  readonly syncWrites?: ReadonlyArray<NativeLocationOutcome>;
  readonly desiredAgentIds?: ReadonlySet<string>;
  readonly adapter: StepFailureConversionService;
  readonly subjects?: ReadonlyArray<{ readonly type: string; readonly name: string }>;
}) => Effect.Effect<
  {
    readonly step: Option.Option<PlannedJobStep<SyncStepRequirements>>;
    readonly retained: ReadonlyArray<NativeLocationOutcome>;
  },
  WorkspaceSyncCleanupFailure,
  | CodingAgentRepository
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceLocation
  | WorkspaceOperations
  | SettingsReader
  | DesiredStateReader
  | NativeWriteAuthority
  | NativeEntryRemoval
  | ConfiguredAgentOutcomesProvider
  | WorkspaceRecords
  | LockfileReader
> = Effect.fn("Sync.collectCleanupPlan")(function* (args) {
  const location = yield* WorkspaceLocation;
  const agentRepo = yield* CodingAgentRepository;
  const desiredAgentIds =
    args.desiredAgentIds ??
    new Set((yield* agentRepo.getMaterializationAgents()).map(({ id }) => id));
  const authority =
    args.prepared?.authority ??
    (yield* captureAgentOutputAuthority().pipe(
      Effect.mapError((cause) =>
        syncRefused({
          category: "internal",
          detail: "Cannot establish native output ownership",
          cause,
        }),
      ),
    ));
  const { discardModified } = yield* ProjectionOutputPosture;
  const preview = yield* reconcileAgentOutputs({
    authority,
    desiredAgentIds,
    expectedNames: args.expectedNames,
    dryRun: true,
    discardModified: discardModified === true,
    ...(args.subjects === undefined ? {} : { subjects: args.subjects }),
    ...(args.prepared === undefined ? {} : { preparedInventory: args.prepared.inventory }),
  });
  const retention = Effect.gen(function* () {
    if (args.desiredAgentIds === undefined) return { locations: [], retainedRows: [] };
    const graph = yield* DesiredStateReader.graph;
    const subjects = graph.nodes.filter(
      (node) =>
        node.enabled &&
        node.type !== "pack" &&
        (args.subjects === undefined ||
          args.subjects.some(
            (subject) => subject.type === node.type && subject.name === node.name,
          )),
    );
    const { required, retainedRows } = yield* captureNativeOutputRequirements(subjects, {
      desiredGraph: graph,
      configuredAgents: [...desiredAgentIds],
      planned: preview.nativeLocations ?? [],
    });
    const locations = required.map((unit): NativeLocationOutcome =>
      unit.state !== "unchanged"
        ? unit
        : {
            ...unit,
            state: "retained",
            reason:
              unit.configuredConsumers.length > 0
                ? `Still required by configured consumers: ${unit.configuredConsumers.join(", ")}.`
                : "Still required by AXM's shared skills policy; no configured agents read this location.",
          },
    );
    return { locations, retainedRows };
  }).pipe(
    Effect.mapError((cause) =>
      syncRefused({
        category: "conflict",
        detail: "Cannot verify retained native outputs",
        cause,
      }),
    ),
  );
  // A planned removal cannot also promise to preserve the same key. Attach
  // retained siblings to the writer even if cleanup itself has no work.
  const writes = (args.syncWrites ?? []).filter(isNativeMutation);
  const changed = new Set(writes.map(nativeUnitKey));
  const files = new Set(writes.map((unit) => unit.address.path));
  const sibling = (unit: NativeLocationOutcome) =>
    unit.state === "retained" && files.has(unit.address.path);
  const retained = (preview.nativeLocations ?? []).filter(
    (unit) => sibling(unit) && !changed.has(nativeUnitKey(unit)),
  );
  const cleanupLocations = (locations: ReadonlyArray<NativeLocationOutcome>) =>
    locations.filter((unit) => !sibling(unit) && !changed.has(nativeUnitKey(unit)));
  const previewNativeLocations = combineNativeLocationOutcomes([
    ...cleanupLocations(preview.nativeLocations ?? []),
    ...(yield* retention).locations,
  ]);
  const previewPaths = preview.removedPaths;
  const verifyTransition =
    args.syncWrites === undefined &&
    (args.desiredAgentIds !== undefined || args.subjects !== undefined) &&
    previewNativeLocations.length > 0;
  if (previewPaths.length === 0 && preview.rowChanges.length === 0 && !verifyTransition)
    return { step: Option.none<PlannedJobStep<SyncStepRequirements>>(), retained };
  const step = Option.some<PlannedJobStep<SyncStepRequirements>>({
    key: "projection:cleanup",
    label: "stale managed agent projections",
    readiness: "ready",
    artifact: {
      path: previewPaths[0] ?? "stale managed agent projections",
      scope: location.scope,
      change: previewPaths.length === 0 ? "unchanged" : "removed",
      fileCount: previewPaths.length,
      nativeLocations: previewNativeLocations,
      targets: previewPaths.map((filePath) => ({ path: filePath, change: "removed" })),
    },
    // Row withdrawals join the closure's accepted-resolution batch, or one the
    // step opens, so they commit with the removals.
    run: Effect.gen(function* () {
      const result = yield* reconcileAgentOutputs({
        authority,
        desiredAgentIds,
        expectedNames: args.expectedNames,
        discardModified: discardModified === true,
        ...(args.subjects === undefined ? {} : { subjects: args.subjects }),
      });
      const { locations, retainedRows } = yield* retention;
      const changes = [...retainedRows, ...result.rowChanges];
      if (changes.length > 0) yield* (yield* AcceptedResolutionWriter).stageProjections(changes);
      return {
        ...result,
        nativeLocations: combineNativeLocationOutcomes([
          ...cleanupLocations(result.nativeLocations ?? []),
          ...locations,
        ]),
      };
    }).pipe(
      (body) => Effect.flatMap(AcceptedResolutionWriter, (accepted) => accepted.withBatch(body)),
      Effect.mapError(args.adapter.toStepFailure),
      Effect.map((result): JobStepResult => {
        const removedPaths = result.removedPaths;
        return {
          result: "success",
          ...(result.warnings.length === 0 ? {} : { warnings: result.warnings }),
          message:
            removedPaths.length === 0
              ? "Retained native entries required by remaining consumers or policy"
              : `Removed ${count(removedPaths.length, "stale managed agent projection")}`,
          artifact: {
            path: removedPaths[0] ?? previewPaths[0] ?? "stale managed agent projections",
            scope: location.scope,
            change: removedPaths.length === 0 ? "unchanged" : "removed",
            fileCount: removedPaths.length,
            ...(result.nativeLocations === undefined
              ? {}
              : { nativeLocations: result.nativeLocations }),
            targets: removedPaths.map((filePath) => ({ path: filePath, change: "removed" })),
          },
        };
      }),
    ),
  });
  return { step, retained };
});

/** Membership and uninstall transitions can require retention without a file removal. */
export const collectCleanupStep = (
  args: Omit<Parameters<typeof collectCleanupPlan>[0], "syncWrites">,
) => Effect.map(collectCleanupPlan(args), ({ step }) => step);

/** Plan the hook reconciliation step when needed, adapting observed failures for the operation. */
export const collectHooksStep = Effect.fn("Sync.collectHooksStep")(function* (args: {
  readonly proposedRefs?: ReadonlyArray<ExtensionRef>;
  readonly facts: ReadonlyArray<ProjectionInvariantFact>;
  readonly adapter: StepFailureConversionService;
  readonly prepared?: PreparedHookProjection;
}) {
  const facts = args.facts;
  const manager = yield* HookManager;
  const location = yield* WorkspaceLocation;
  if (args.prepared === undefined && !projectionFactsNeedReconciliation(facts))
    return Option.none<PlannedJobStep<SyncStepRequirements>>();
  const proposedResult =
    args.prepared === undefined
      ? undefined
      : yield* Effect.result(observeProjectionPlans(args.prepared.plans));
  if (proposedResult !== undefined && Result.isFailure(proposedResult)) {
    return Option.some<PlannedJobStep<SyncStepRequirements>>({
      key: SYNC_RECOVERY_IDS.hookProjections,
      label: "managed hook projections",
      readiness: "error",
      errorMessage: args.adapter.toStepFailure(proposedResult.failure).detail,
    });
  }
  const proposed = proposedResult?.success;
  const agentOutcomes =
    args.prepared?.agentOutcomes ??
    (manager.configuredAgentOutcomes === undefined
      ? []
      : yield* manager.configuredAgentOutcomes("projected"));
  const artifact = {
    path: "managed hook projections",
    scope: location.scope,
    change: (
      proposed === undefined
        ? projectionFactsNeedReconciliation(facts)
        : proposed.some(({ nativeLocations }) => nativeLocations?.some(isNativeMutation))
    )
      ? "updated"
      : "unchanged",
    agentOutcomes,
    managedRegions: managedRegionsForFacts(facts),
    nativeLocations: combineNativeLocationOutcomes(
      proposed === undefined
        ? facts.flatMap((fact) => fact.observation.nativeLocations ?? [])
        : proposed.flatMap((observation) => observation.nativeLocations ?? []),
    ),
  } satisfies JobStepArtifact;
  const blocked = agentOutcomes.filter(({ outcome }) => outcome === "blocked");
  if (blocked.length > 0) {
    return Option.some<PlannedJobStep<SyncStepRequirements>>({
      key: SYNC_RECOVERY_IDS.hookProjections,
      label: projectionDivergenceLabel("managed hook projections", facts),
      readiness: "error",
      errorMessage: blocked
        .map(({ name, agentId, reason }) => `${name} for ${agentId}: ${reason}`)
        .join("; "),
      artifact,
    });
  }
  const exposure = yield* retainedProjectionExposure(
    ["hook"],
    facts,
    artifact.nativeLocations,
    args.adapter,
    args.proposedRefs,
  );
  if ("errorMessage" in exposure)
    return Option.some<PlannedJobStep<SyncStepRequirements>>({
      key: SYNC_RECOVERY_IDS.hookProjections,
      label: "managed hook projections",
      readiness: "error",
      errorMessage: exposure.errorMessage,
      artifact,
    });
  return Option.some<PlannedJobStep<SyncStepRequirements>>({
    key: SYNC_RECOVERY_IDS.hookProjections,
    label: projectionDivergenceLabel("managed hook projections", facts),
    readiness: "ready",
    artifact,
    ...exposure,
    run: Effect.gen(function* () {
      if (args.prepared === undefined) yield* applyPlannedProjections(manager);
      else yield* applyProjectionPlans(args.prepared.plans);
      const nativeObservation = yield* manager.aggregateProjectionObservation;
      const currentOutcomes =
        manager.configuredAgentOutcomes === undefined
          ? []
          : yield* manager.configuredAgentOutcomes("current");
      return {
        result: "success",
        message: "Reconciled managed native hook entries",
        artifact: {
          ...artifact,
          change: nativeObservation.nativeLocations?.some(isNativeMutation)
            ? "updated"
            : "unchanged",
          agentOutcomes: currentOutcomes,
          ...(nativeObservation.nativeLocations === undefined
            ? {}
            : { nativeLocations: nativeObservation.nativeLocations }),
        },
      } satisfies JobStepResult;
    }).pipe(Effect.mapError(args.adapter.toStepFailure)),
  });
});

const instructionPlan = (
  step?: PlannedJobStep<SyncStepRequirements>,
  warnings: ReadonlyArray<string> = [],
) => ({ step: Option.fromUndefinedOr(step), warnings });

/**
 * Plan managed instruction reconciliation for the proposed references and configured agents,
 * preserving preparation failures.
 */
export const collectInstructionPlan = Effect.fn("Sync.collectInstructionPlan")(function* (args: {
  readonly proposedRefs?: ReadonlyArray<ExtensionRef>;
  readonly configuredAgents?: ReadonlyArray<string>;
  readonly newlyConfiguredAgentIds?: ReadonlyArray<string>;
  readonly nativeProjection?: NativeProjectionOptions;
  readonly prepared?: Effect.Success<ReturnType<RuleManagerService["prepareProjection"]>>;
  readonly projectionFacts: ReadonlyArray<ProjectionInvariantFact>;
  readonly knowledgeFacts?: ReadonlyArray<ProjectionInvariantFact>;
  /** Native region writes already declared by preceding steps in this closure. */
  readonly precedingNativeLocations?: ReadonlyArray<NativeLocationOutcome>;
  readonly touchesRule: boolean;
  readonly adapter: StepFailureConversionService;
}) {
  const location = yield* WorkspaceLocation;
  const preparedResult =
    args.prepared === undefined
      ? undefined
      : yield* Effect.result(observeProjectionPlans(args.prepared));
  if (preparedResult !== undefined && Result.isFailure(preparedResult)) {
    return instructionPlan({
      key: SYNC_RECOVERY_IDS.instructionReconcile,
      readiness: "error",
      label: "instruction files",
      errorMessage: args.adapter.toStepFailure(preparedResult.failure).detail,
    });
  }
  const projectionFacts =
    preparedResult === undefined
      ? args.projectionFacts
      : preparedResult.success.map((unit) => makeProjectionInvariantFact(unit, location.scope));
  const posture = yield* ProjectionOutputPosture;
  const overrides = {
    replaceUnrecorded: posture.replaceUnrecorded === true,
    discardModified: posture.discardModified === true,
  };
  const settings = yield* SettingsReader;
  const config = yield* settings.instructionsConfig;
  const manager = yield* RuleManager;
  const applyRules =
    args.prepared === undefined
      ? applyPlannedProjections({
          projectionPlans: () => manager.projectionPlans(args.nativeProjection),
        })
      : applyProjectionPlans(args.prepared);
  if (Option.isNone(config) || config.value === false) {
    if (!args.touchesRule || !projectionFactsNeedReconciliation(projectionFacts))
      return instructionPlan();
    const targets = projectionFileTargets(projectionFacts);
    const artifact = {
      path: targets[0]?.path ?? "managed Rules region",
      scope: location.scope,
      change: targets[0]?.change ?? "updated",
      targets,
      managedRegions: managedRegionsForFacts(projectionFacts),
      nativeLocations: combineNativeLocationOutcomes(
        projectionFacts.flatMap((fact) => fact.observation.nativeLocations ?? []),
      ),
    } satisfies JobStepArtifact;
    const exposure = yield* retainedProjectionExposure(
      ["rule"],
      projectionFacts,
      artifact.nativeLocations,
      args.adapter,
      args.proposedRefs,
    );
    if ("errorMessage" in exposure)
      return instructionPlan({
        key: SYNC_RECOVERY_IDS.instructionReconcile,
        label: "managed Rules region",
        readiness: "error",
        errorMessage: exposure.errorMessage,
        artifact,
      });
    return instructionPlan({
      key: SYNC_RECOVERY_IDS.instructionReconcile,
      readiness: "ready",
      label: projectionDivergenceLabel("managed Rules region", projectionFacts),
      artifact,
      ...exposure,
      run: applyRules.pipe(
        Effect.andThen(manager.aggregateProjectionObservation),
        Effect.mapError(args.adapter.toStepFailure),
        Effect.map((observation): JobStepResult => ({
          result: "success",
          message: "Reconciled the managed Rules region",
          artifact: {
            ...artifact,
            ...(observation.nativeLocations === undefined
              ? {}
              : { nativeLocations: observation.nativeLocations }),
          },
        })),
      ),
    });
  }

  const priorConfiguredAgents = yield* settings.configuredAgents;
  const configuredAgents = args.configuredAgents ?? priorConfiguredAgents;
  const eligibleAgentIds = (args.newlyConfiguredAgentIds ?? []).filter(
    (agent) => !priorConfiguredAgents.includes(agent) && configuredAgents.includes(agent),
  );
  const resolvedConfig = resolveInstructionsConfig(config.value);
  const path = yield* Path.Path;
  const sourceLocations = [
    ...(args.touchesRule
      ? projectionFacts.flatMap((fact) => fact.observation.nativeLocations ?? [])
      : []),
    ...(args.precedingNativeLocations ?? []),
  ];
  const sourceWrites = sourceLocations
    .filter((unit) => unit.address.kind === "region" && isNativeMutation(unit))
    .flatMap((unit) => [unit.address.path, ...unit.aliases]);
  const withdrawnSources = sourceLocations.flatMap((unit) =>
    unit.address.kind === "region" && unit.state === "removed"
      ? [unit.address.path, ...unit.aliases]
      : [],
  );
  const prospectiveRoots = [
    ...new Set(
      sourceLocations
        .filter(
          (unit) =>
            unit.address.kind === "region" &&
            (unit.state === "created" || unit.state === "updated"),
        )
        .flatMap((unit) => [unit.address.path, ...unit.aliases])
        .filter((source) => source.endsWith(path.sep + path.normalize(resolvedConfig.fileName)))
        .map((source) =>
          path.resolve(
            source,
            ...path
              .normalize(resolvedConfig.fileName)
              .split(path.sep)
              .map(() => ".."),
          ),
        ),
    ),
  ];
  // Rows are read first, so a lockfile this CLI cannot read refuses here.
  const rows = yield* readInstructionRows;
  const { priorRouteTargets, ...observed } = yield* observeInstructionProjection({
    workspaceRoot: location.baseDir,
    nativeDirectoryInputs: location.nativeDirectoryInputs,
    scope: location.scope,
    configuredAgents,
    eligibleAgentIds,
    ...(eligibleAgentIds.length === 0 ? {} : { priorConfiguredAgents }),
    config: resolvedConfig,
    prospectiveRoots,
    rows,
    ...overrides,
  });
  // The prior membership's routes come from the observation above when it
  // contains that membership; otherwise that membership is observed on its own.
  const priorTargets =
    eligibleAgentIds.length === 0
      ? []
      : (priorRouteTargets ??
        (yield* observeInstructionProjection({
          workspaceRoot: location.baseDir,
          nativeDirectoryInputs: location.nativeDirectoryInputs,
          scope: location.scope,
          configuredAgents: priorConfiguredAgents,
          config: resolvedConfig,
          symlinkSupported: observed.symlinkSupported,
          rows,
        })).plan.items.flatMap((item) => (item.action === "skip" ? [] : [item.targetPath])));
  const priorEntries = yield* Effect.forEach(priorTargets, (target) =>
    resolveNativeEntry(target).pipe(
      Effect.map((entry) => entry.entryPath),
      Effect.option,
    ),
  );
  const previousPaths = new Set(priorEntries.flatMap(Option.toArray));
  const priorRoutesKnown = priorEntries.every(Option.isSome);
  const eligibleTargets = (yield* Effect.forEach(observed.plan.items, (item) =>
    Effect.gen(function* () {
      if (!priorRoutesKnown || item.action === "skip" || !eligibleAgentIds.includes(item.agentId))
        return [];
      const entry = yield* resolveNativeEntry(item.targetPath).pipe(Effect.option);
      return Option.isSome(entry) && !previousPaths.has(entry.value.entryPath)
        ? [entry.value.entryPath]
        : [];
    }),
  )).flat();
  const snapshot = { ...observed, eligibleTargets };
  const instructionEffects = instructionProjectionEffects(snapshot, sourceWrites);
  const regionCurrent = !args.touchesRule || !projectionFactsNeedReconciliation(projectionFacts);
  const current =
    snapshot.status.missingSources.length === 0 &&
    regionCurrent &&
    instructionProjectionIsCurrent(snapshot) &&
    instructionEffects.length === 0;
  if (current)
    return instructionPlan(
      undefined,
      snapshot.status.items.flatMap((item) =>
        item.sizeWarning === undefined ? [] : [item.sizeWarning],
      ),
    );

  const readiness = yield* instructionReconciliationReadiness({
    snapshot,
    workspaceRoot: location.baseDir,
  });
  if (Option.isSome(readiness)) {
    return instructionPlan({
      key: SYNC_RECOVERY_IDS.instructionReconcile,
      readiness: "error",
      label: "instruction files",
      errorMessage: args.adapter.toStepFailure(readiness.value).detail,
    });
  }

  const ruleTargets = args.touchesRule ? projectionFileTargets(projectionFacts) : [];
  const instructionTargets = [
    ...instructionEffects.map((effect) => ({
      ...effect,
      path: path.relative(location.baseDir, effect.path),
    })),
    // Recording an identical copy, withdrawing an orphaned row, or retaining
    // an edited stale copy writes only the lockfile.
    ...(instructionProjectionRecordsRows(snapshot)
      ? [{ path: path.relative(location.baseDir, location.lockPath), change: "updated" as const }]
      : []),
  ];
  const targets = mergeArtifactTargets([...ruleTargets, ...instructionTargets]);
  const withdrawingRoutes = new Set(
    snapshot.status.items
      .filter((item) => withdrawnSources.includes(item.sourceFile))
      .map((item) => item.targetFile),
  );
  const artifact = {
    path: targets[0]?.path ?? resolvedConfig.fileName,
    scope: location.scope,
    change: targets[0]?.change ?? "updated",
    managedRegions: args.touchesRule ? managedRegionsForFacts(projectionFacts) : [],
    nativeLocations: combineNativeLocationOutcomes([
      // A retiring source may also retire its owned aliases. Their final
      // readback supplies evidence; they are not promised unchanged here.
      ...instructionProjectionNativeLocations(snapshot, "reconcile", sourceWrites).filter(
        (unit) =>
          !unit.policyReasons.includes("instruction-propagation") ||
          ![unit.address.path, ...unit.aliases].some((route) => withdrawingRoutes.has(route)),
      ),
      ...projectionFacts.flatMap((fact) => fact.observation.nativeLocations ?? []),
    ]),
    targets,
  } satisfies JobStepArtifact;

  const exposure = yield* Effect.gen(function* () {
    const copiesInstructionContent = artifact.nativeLocations.some(
      (unit) =>
        unit.policyReasons.includes("instruction-propagation") &&
        (unit.state === "created" || unit.state === "updated"),
    );
    if (!copiesInstructionContent)
      return yield* retainedProjectionExposure(
        ["rule"],
        projectionFacts,
        artifact.nativeLocations,
        args.adapter,
        args.proposedRefs,
      );
    // An alias exposes the entire instruction source, including the other owner's region.
    // The caller's planned facts are authoritative, including an empty Rule set.
    // Reading the current graph here loses Pack recovery's proposed members.
    const ruleFacts = projectionFacts;
    const knowledgeFacts =
      args.knowledgeFacts ??
      (yield* (yield* KnowledgeManager).observedProjectionPlans(
        undefined,
        observeObservedPlans,
      )).map((unit) => makeProjectionInvariantFact(unit, location.scope));
    return yield* retainedProjectionExposure(
      ["rule", "knowledge"],
      [...ruleFacts, ...knowledgeFacts],
      artifact.nativeLocations,
      args.adapter,
      args.proposedRefs,
    );
  }).pipe(
    Effect.catch((cause) =>
      Effect.succeed({
        readiness: "error" as const,
        errorMessage: args.adapter.toStepFailure(cause).detail,
      }),
    ),
  );
  if ("errorMessage" in exposure)
    return instructionPlan({
      key: SYNC_RECOVERY_IDS.instructionReconcile,
      label: "instruction files",
      readiness: "error",
      errorMessage: exposure.errorMessage,
      artifact,
    });
  return instructionPlan({
    key: SYNC_RECOVERY_IDS.instructionReconcile,
    readiness: "ready",
    label: projectionDivergenceLabel("instruction files", projectionFacts),
    artifact,
    ...exposure,
    // Projection rows the step stages join the enclosing accepted-resolution
    // batch, or one the step opens, so they commit with its native writes.
    run: Effect.gen(function* () {
      if (args.touchesRule) {
        yield* recordInstructionCopiesBeforeSourceWrite({ configuredAgents });
        yield* applyRules;
      }
      const ruleLocations = args.touchesRule
        ? ((yield* manager.aggregateProjectionObservation).nativeLocations ?? [])
        : [];
      const result = yield* reconcileInstructionAliases({
        withdrawnSources,
        configuredAgents,
        eligibleAgentIds,
        eligibleTargets,
        ...overrides,
      });
      return combineNativeLocationOutcomes([
        ...ruleLocations,
        ...(Option.isSome(result) ? result.value.nativeLocations : []),
      ]);
    }).pipe(
      (body) => Effect.flatMap(AcceptedResolutionWriter, (accepted) => accepted.withBatch(body)),
      Effect.mapError(args.adapter.toStepFailure),
      Effect.map((nativeLocations): JobStepResult => ({
        result: "success",
        message: "Reconciled canonical instructions, aliases, and gitignore entries",
        // Region rewrites are flagged in the preview only; a replaced
        // whole-file copy loses the edit outright, so it is also a warning.
        ...warningsField(replacedModifiedWarnings(instructionTargets)),
        artifact: { ...artifact, nativeLocations },
      })),
    ),
  });
});

export const collectInstructionStep = (...args: Parameters<typeof collectInstructionPlan>) =>
  Effect.map(collectInstructionPlan(...args), ({ step }) => step);

// Rule materialization and instruction reconciliation are ordered explicitly in
// the plan so aliases are updated only after canonical content is current.

/** Assemble the ordered synchronization jobs and evidence into one workspace plan. */
export const makeSyncPlan = <R>({
  graph,
  scope,
  adapter,
  materializeSteps,
  knowledgeStep,
  hooksStep,
  cleanupStep,
  retained = [],
  instructionStep,
  retirementStep,
  releaseAge,
  name = SYNC_PLAN_NAME,
  description = SYNC_PLAN_DESCRIPTION,
}: {
  readonly graph: DesiredStateGraph;
  readonly scope: JobStepArtifact["scope"];
  readonly adapter: StepFailureConversionService;
  readonly materializeSteps: ReadonlyArray<PlannedJobStep<R>>;
  readonly knowledgeStep: Option.Option<PlannedJobStep<R>>;
  readonly hooksStep: Option.Option<PlannedJobStep<R>>;
  readonly cleanupStep: Option.Option<PlannedJobStep<R>>;
  readonly retained?: ReadonlyArray<NativeLocationOutcome>;
  readonly instructionStep: Option.Option<PlannedJobStep<R>>;
  readonly retirementStep?: PlannedJobStep<R>;
  readonly releaseAge: ReleaseAgeOperationEvidence;
  readonly name?: string;
  readonly description?: string;
}) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const acceptedWriter = yield* AcceptedResolutionWriter;
    const configuredAgentIds = yield* settings.configuredAgents;
    const nativePath = (value: string) => value.split("#", 1)[0] ?? value;
    const member = (step: MaterializationStep<R>) => {
      const keys = new Set(retainedPackageKeysForStep(step).map((key) => `retained:${key}`));
      for (const { type, name } of step.subjects ?? []) {
        if (type === "rule" || type === "knowledge" || type === "hook")
          keys.add("native:instruction-contributors");
        const node = graph.nodes.find((node) => node.type === type && node.name === name);
        if (node === undefined) continue;
        keys.add(`subject:${node.type}:${node.name}`);
        if (node.type === "mcp-server" && isSourcedDesiredExtension(node)) {
          for (const sourceKey of Option.toArray(desiredMcpSourceKey(node.identity)))
            keys.add(`mcp-source:${sourceKey}`);
        }
        if (node.type === "pack") {
          const identity = desiredPackageKey(node.identity);
          keys.add(`pack:${identity}`);
          if (
            graph.nodes.some(
              (member) =>
                (member.type === "rule" || member.type === "hook" || member.type === "knowledge") &&
                member.origins.some(
                  (origin) => origin.type === "pack" && origin.pack.fqn === identity,
                ),
            )
          ) {
            keys.add("native:instruction-contributors");
          }
        }
        for (const origin of node.origins)
          if (origin.type === "pack") keys.add(`pack:${origin.pack.fqn}`);
      }
      for (const unit of step.artifact?.nativeLocations ?? []) {
        if (unit.address.kind === "key-path" && isNativeMutation(unit))
          keys.add(`path:${unit.address.path}`);
      }
      for (const target of [
        ...(step.artifact?.targets ?? []),
        ...(step.artifact?.managedRegions ?? []),
      ]) {
        const file = nativePath(target.path);
        if (!file.endsWith(SETTINGS_FILENAME) && !file.endsWith(LOCKFILE_NAME))
          keys.add(`path:${file}`);
      }
      return { step, keys };
    };
    const aggregate = (step: PlannedJobStep<R>) => {
      const item = member(step);
      item.keys.add("native:instruction-contributors");
      return item;
    };
    const isRule = (step: PlannedJobStep<R>) => step.subjects?.some(({ type }) => type === "rule");
    // Storage documents alone do not couple writes. Materialize before
    // rendering the corresponding shared outputs and running cleanup.
    const components = dependentStepGroups([
      ...materializeSteps.filter((step) => !isRule(step)).map(member),
      ...Option.toArray(knowledgeStep).map(aggregate),
      ...materializeSteps.filter(isRule).map(member),
      ...Option.toArray(hooksStep).map(aggregate),
      ...Option.toArray(cleanupStep).map(member),
      ...Option.toArray(instructionStep).map(aggregate),
      ...(retirementStep === undefined ? [] : [member(retirementStep)]),
    ]);
    // Keep the named refusals of a fully blocked group individually visible.
    const reportedComponents = components.flatMap((component) =>
      component.steps.every((step) => step.readiness === "error")
        ? component.steps.map((step) => ({ ...component, steps: [step] }))
        : [component],
    );
    const closures = yield* Effect.forEach(reportedComponents, ({ keys, steps }) => {
      // Read back this closure's subjects. An independent unfinished Pack
      // cannot make a skill closure depend on unrelated aggregate projections.
      const subjects = graph.nodes.filter(
        (node) =>
          keys.has(`subject:${node.type}:${node.name}`) ||
          (node.type === "mcp-server" &&
            isSourcedDesiredExtension(node) &&
            Option.exists(desiredMcpSourceKey(node.identity), (sourceKey) =>
              keys.has(`mcp-source:${sourceKey}`),
            )) ||
          node.origins.some(
            (origin) => origin.type === "pack" && keys.has(`pack:${origin.pack.fqn}`),
          ) ||
          (keys.has("native:instruction-contributors") &&
            (node.type === "rule" || node.type === "hook" || node.type === "knowledge")),
      );
      const scopedSubjects = subjects.length === 0 ? undefined : subjects;
      const siblings = retained.filter((unit) => keys.has(`path:${unit.address.path}`));
      const single = steps.length === 1 ? steps[0] : undefined;
      if (single !== undefined && single.readiness !== "error")
        return Effect.succeed({
          ...single,
          run: runWorkspaceTransaction<
            {
              readonly result: JobStepResult;
              readonly verify: Effect.Effect<void, StepFailure, R>;
              readonly retained: ReadonlyArray<NativeRetentionWitness>;
            },
            OperationRefused | StepFailure,
            R | Effect.Services<ReturnType<typeof validateNativeOutputPostconditions>>
          >({
            transition: Effect.gen(function* () {
              const retained = yield* captureNativeOutputRetention([
                ...(single.artifact?.nativeLocations ?? []),
                ...siblings,
              ]);
              // Standalone materializers also run their presence check. Here both
              // postconditions belong to this one closure after its last write.
              const { result, verify } = yield* (
                single.materialize ??
                single.run.pipe(Effect.map((result) => ({ result, verify: Effect.void })))
              );
              if (result.result === "error") return yield* result.error;
              return { result, retained, verify };
            }),
            validate: ({ result, retained, verify }) =>
              Effect.gen(function* () {
                yield* verify;
                if (result.result === "success")
                  yield* validateNativeOutputPostconditions(
                    result.artifact?.nativeLocations ?? [],
                    single.artifact?.nativeLocations ?? [],
                    retained,
                    scopedSubjects,
                    graph,
                  );
              }),
          }).pipe(
            Effect.map(({ result }) => result),
            Effect.mapError(adapter.toStepFailure),
          ),
        });
      if (single !== undefined) return Effect.succeed(single);
      const artifacts = steps.flatMap((step) =>
        step.artifact === undefined ? [] : [step.artifact],
      );
      return buildReconciliationClosure<
        OperationRefused | WorkspaceSnapshotError,
        R | Effect.Services<ReturnType<typeof validateNativeOutputPostconditions>>
      >({
        nativeReaderContext: {
          workspaceRoot: location.baseDir,
          nativeDirectoryInputs: location.nativeDirectoryInputs,
          configuredAgentIds,
        },
        toStepFailure: (failure) =>
          failure._tag === "StepFailure" ? failure : adapter.toStepFailure(failure),
        label: steps.map((step) => step.label).join("; "),
        message: "Reconciled dependent workspace state",
        acceptedResolutions: acceptedWriter.withBatch,
        artifact: {
          path: artifacts[0]?.path ?? settingsDisplayPath(scope),
          scope,
          change: "updated",
          targets: artifacts.flatMap((artifact) => artifact.targets ?? []),
          references: artifacts.flatMap((artifact) => artifact.references ?? []),
          managedRegions: artifacts.flatMap((artifact) => artifact.managedRegions ?? []),
        },
        children: steps.map((step) => ({ step, coverage: "ineligible" })),
        // Check both current postimages once, including a batch with no document write.
        validate: Effect.forEach(
          [location.settingsPath, location.lockPath],
          (target) => protectWorkspacePath(target),
          { discard: true },
        ),
        captureNativeRetention: (expected) =>
          captureNativeOutputRetention([...expected, ...siblings]),
        validateNativeOutputs: (evidence, expected, retained) =>
          validateNativeOutputPostconditions(evidence, expected, retained, scopedSubjects, graph),
      });
    });
    return {
      _tag: "Plan",
      name,
      description: Option.some(description),
      jobs: [
        {
          concurrency: 1,
          executionPolicy: "best-effort",
          steps: closures.flatMap((step) => (step === undefined ? [] : [step])),
        },
      ],
      releaseAge,
      presentation: SYNC_PRESENTATION,
    } satisfies Plan<
      | R
      | WorkspaceOperations
      | WorkspaceTransactionScope
      | FileSystem.FileSystem
      | Path.Path
      | Effect.Services<ReturnType<typeof validateNativeOutputPostconditions>>
    >;
  });
