import { previewMcpServerWithdrawal, removeMcpServerFromAgents } from "../agent-adapters/index.js";
import { resolveNativeReferent, type NativeLocationOutcome } from "../locations/index.js";
/**
 * Desired-state materialization planning: select desired nodes, judge
 * observed-materialization currency, and assemble the per-extension
 * materialize steps of a sync plan. Configured-entry resolution comes from
 * the resolution capability and MCP server installation from the MCP
 * manager's port, so this module reaches for a capability rather than asking
 * the application to hand it another feature's policy.
 *
 * @experimental All exports from this module are unstable and may change without notice.
 */

import { acquiredFilesForRef, skillDirectoryNameForRef } from "../acquisition/index.js";
import { fromFileLocation, toFileLocation } from "@agentxm/host-primitives";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import type { VersionRange } from "@agentxm/extension-model/unstable/version-constraints";
import type * as Scope from "effect/Scope";
import type { RegistryClientFactory } from "@agentxm/registry-client";
import { SourceHostProviders, WorkspaceCatalog } from "../sources/index.js";
import * as semver from "semver";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import {
  PackManager,
  McpServerManager,
  HookManager,
  KnowledgeManager,
  RuleManager,
  SkillManager,
  SubagentManager,
  skillArtifactFromTargets,
  type McpConnectionInstallRequirements,
  type McpServerManagerService,
  type PreparedHookProjection,
  type RuleManagerService,
  type KnowledgeManagerService,
  type NativeProjectionOptions,
} from "../materialization/index.js";
import {
  buildMaterializeOperation,
  extensionRefRegistryLifecycle,
  targetFromRef,
  toStepKey,
} from "./extensions/operations.js";
import {
  extensionRefLifecycleWarnings,
  makeConfiguredReleaseAgePolicy,
  type ConfiguredReleaseAgePolicy,
  normalizeReleaseAgeRecords,
  ReleaseAgePosture,
  resolveConfiguredHook,
  resolveConfiguredPack,
  resolveConfiguredKnowledge,
  resolveConfiguredMcpServer,
  resolveConfiguredRule,
  resolveConfiguredSkill,
  resolveConfiguredSubagent,
  type ResolvedConfiguredEntry,
} from "../resolution/index.js";
import {
  settingsEntries,
  type Settings,
  acceptedResolutionRef,
  lockEntryToSourceParams,
  lockEntryVersion,
  acceptedCanonicalObservation,
  observeDesiredUsableCanonical,
  isSourcedDesiredExtension,
  desiredProblemSubject,
  desiredStateProblemsText,
  DesiredStateReader,
  unresolvedPackRoutes,
  desiredReachability,
  LockfileReader,
  SettingsReader,
  type SettingsReaderService,
  WorkspaceLocation,
  WorkspaceRecords,
  type WorkspaceLocationService,
  usableAcceptedCanonicalFrom,
  type AcceptedCanonicalObservation,
  type CanonicalObservation,
  type DesiredExtensionNode,
  type DesiredStateGraph,
  type DesiredStateReaderService,
  type ExtensionInventory,
  desiredMcpSourceKey,
  McpSourceKey,
  desiredPackageKey,
} from "../workspace-state/index.js";
import {
  acceptedResolutionIncompatibleRecovery,
  acceptedResolutionIncompatibleText,
  canonicalObservationFactText,
  CodingAgentRepository,
  agentOutputAuthorityFrom,
  expectedProjectionNames,
  inspectDesiredMcpServer,
  inspectDisabledMcpServerForWithdrawal,
  installedInventoryItem,
  observeMaterializationCurrency,
  makeExtensionConstraintInvariantFact,
  type ExpectedProjectionNames,
  type ProjectionParticipantRequirements,
  type CodingAgentRepositoryService,
  nativeArtifactLocationOutcomes,
} from "../projection/index.js";
import {
  type ReleaseAgeOperationEvidence,
  type JobStepArtifact,
  type JobStepArtifactTarget,
  type ConfiguredAgentOutcome,
  type Plan,
  type PlannedJobStep,
  OperationRefused,
  materializationTransitionLabel,
  type MaterializationTransition,
} from "../operations/index.js";

import { type ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { type SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { type McpServerExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import type { PackRef } from "@agentxm/extension-model/unstable/extensions/refs/pack";
import { type HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import { type KnowledgeExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/knowledge";
import { type RuleExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/rule";
import { type SubagentExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/subagent";
import {
  parseExtensionFqnParts,
  toExtensionTypePlural,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import { type SyncPolicyFailure, syncRefused } from "./errors.js";
import { kernelFailureToStepFailure } from "./failure-rendering.js";
import {
  SYNC_RECOVERY_IDS,
  buildInlineMcpServerSyncOperation,
  type SyncStepRequirements,
} from "./plan.js";
import type { StepFailureConversionService } from "./step-failure-conversion.js";

export interface SyncSelection {
  readonly target: Option.Option<string>;
  readonly types: ReadonlyArray<Exclude<ExtensionType, "pack">>;
  /**
   * The exact desired nodes an activation change moves. Narrower than a
   * target or a type: an identity is not always a parseable name, and a type
   * would sweep every sibling into the change.
   */
  readonly subjects?: ReadonlyArray<{ readonly type: ExtensionType; readonly name: string }>;
}

const isSubject = (
  selection: SyncSelection,
  node: { readonly type: ExtensionType; readonly name: string },
): boolean =>
  selection.subjects?.some(
    (subject) => subject.type === node.type && subject.name === node.name,
  ) === true;

export const selectedDesiredNodes = (
  graph: DesiredStateGraph,
  selection: SyncSelection,
): ReadonlyArray<DesiredExtensionNode> => {
  if (selection.subjects !== undefined) {
    return graph.nodes.filter((node) => isSubject(selection, node));
  }
  if (Option.isSome(selection.target)) {
    const target = selection.target.value;
    const parsed = parseExtensionFqnParts(target);
    if (parsed === undefined) return [];
    if (parsed.type === "pack") {
      return graph.nodes.filter(
        (node) =>
          (node.type === "pack" && desiredPackageKey(node.identity) === target) ||
          node.origins.some((origin) => origin.type === "pack" && origin.pack.fqn === target),
      );
    }
    return graph.nodes.filter(
      (node) => node.type === parsed.type && desiredPackageKey(node.identity) === target,
    );
  }
  if (selection.types.length > 0) {
    return graph.nodes.filter((node) => selection.types.some((type) => node.type === type));
  }
  return graph.nodes;
};

/** The problems a selection is about: every Pack problem for a type sweep, else the subjects' own. */
export const scopedProblems = (
  graph: DesiredStateGraph,
  selection: SyncSelection,
): DesiredStateGraph["problems"] => {
  if (selection.subjects !== undefined) {
    return graph.problems.filter((problem) => {
      const subject = desiredProblemSubject(problem);
      return (
        subject.kind === "extension" &&
        isSubject(selection, { type: subject.type, name: subject.name })
      );
    });
  }
  if (Option.isNone(selection.target) && selection.types.length === 0) return graph.problems;
  if (selection.types.length > 0) {
    return graph.problems.filter((problem) => {
      const subject = desiredProblemSubject(problem);
      return subject.kind === "pack" || selection.types.some((type) => subject.type === type);
    });
  }
  if (Option.isNone(selection.target)) return graph.problems;
  const target = selection.target.value;
  const parsed = parseExtensionFqnParts(target);
  if (parsed === undefined) return graph.problems;
  if (parsed.type === "pack") {
    return graph.problems.filter((problem) => {
      const subject = desiredProblemSubject(problem);
      return subject.kind === "pack" && subject.pack === target;
    });
  }
  return graph.problems.filter((problem) => {
    const subject = desiredProblemSubject(problem);
    return (
      subject.kind === "extension" && subject.type === parsed.type && subject.name === parsed.name
    );
  });
};

export const recoverableExternalPackName = (
  graph: DesiredStateGraph,
  problem: DesiredStateGraph["problems"][number],
): string | undefined => {
  const subject = desiredProblemSubject(problem);
  if (subject.kind !== "pack") return undefined;
  const node = graph.nodes.find(
    (candidate) =>
      candidate.type === "pack" && desiredPackageKey(candidate.identity) === subject.pack,
  );
  if (node === undefined || node.identity.authority === "workspace") return undefined;
  return node.name;
};

export interface ConfiguredPackRecovery<
  R = SyncStepRequirements | McpConnectionInstallRequirements,
> {
  readonly packNames: ReadonlySet<string>;
  readonly graph: DesiredStateGraph;
  readonly refs: ReadonlyArray<ExtensionRef>;
  readonly releaseAge: Plan["releaseAge"];
  readonly steps: ReadonlyArray<PlannedJobStep<R>>;
}

const configuredReleaseAge = (
  resolved:
    | ResolvedConfiguredEntry<ExtensionRef>
    | {
        readonly ref: ExtensionRef;
        readonly versionRange: Option.Option<never>;
      },
): ResolvedConfiguredEntry<ExtensionRef>["releaseAge"] =>
  "releaseAge" in resolved ? resolved.releaseAge : undefined;

const registryVersion = (ref: SkillExtensionRef | SubagentExtensionRef): string | undefined =>
  ref.refType === "registry" ? ref.version : undefined;

const skillSyncArtifact = (args: {
  readonly ref: SkillExtensionRef;
  readonly agentRepo: CodingAgentRepositoryService;
  readonly fs: FileSystem.FileSystem;
  readonly materializationAgentIds?: ReadonlyArray<string>;
  readonly path: Path.Path;
  readonly location: WorkspaceLocationService;
  readonly settings: SettingsReaderService;
}) =>
  Effect.gen(function* () {
    const materializationAgents =
      args.materializationAgentIds === undefined
        ? yield* args.agentRepo
            .getMaterializationAgents()
            .pipe(Effect.provideService(SettingsReader, args.settings))
        : yield* args.agentRepo.all.pipe(
            Effect.map((agents) =>
              agents.filter((agent) => args.materializationAgentIds?.includes(agent.id) === true),
            ),
          );
    const resolved = yield* Effect.forEach(
      materializationAgents,
      (agent) =>
        agent
          .resolveEffectiveSkillsDir({
            workspaceRoot: args.location.baseDir,
            scope: args.location.scope,
          })
          .pipe(
            Effect.provideService(FileSystem.FileSystem, args.fs),
            Effect.provideService(Path.Path, args.path),
            Effect.map((outcome) => ({ agent, outcome })),
          ),
      { concurrency: 16 },
    );
    const targets = resolved.flatMap(({ agent, outcome }) =>
      outcome._tag === "supported" ? [{ agentId: agent.id, targetDir: outcome.dir }] : [],
    );
    const directoryName = yield* skillDirectoryNameForRef(args.ref).pipe(
      Effect.mapError((cause) =>
        syncRefused({
          category: "validation",
          detail: `Cannot read Skill identity for ${args.ref.skill.name}`,
          cause,
        }),
      ),
    );
    if (Option.isNone(directoryName))
      return {
        path: args.ref.skill.name,
        scope: args.location.scope,
        change: "updated" as const,
        nativeLocations: [],
        references: [
          {
            path: args.ref.skill.name,
            state: "unknown" as const,
            reason:
              "Native output locations depend on skill content that has not been observed in this planning phase.",
          },
        ],
      };
    const artifact = yield* skillArtifactFromTargets({
      targets,
      workspaceRoot: args.location.baseDir,
      sanitizedName: directoryName.value,
      scope: args.location.scope,
      change: "updated",
    }).pipe(
      Effect.provideService(FileSystem.FileSystem, args.fs),
      Effect.provideService(Path.Path, args.path),
    );
    const version = registryVersion(args.ref);
    const nativeLocations = yield* nativeArtifactLocationOutcomes({
      workspaceRoot: args.location.baseDir,
      scope: args.location.scope,
      agents: yield* args.agentRepo.all,
      configuredAgentIds: new Set(materializationAgents.map(({ id }) => id)),
      sharedSkillPolicy: true,
      targets: (artifact.targets ?? []).map((target) => ({
        path: target.path,
        kind: "skill",
        state: "updated",
      })),
    }).pipe(
      Effect.provideService(FileSystem.FileSystem, args.fs),
      Effect.provideService(Path.Path, args.path),
      Effect.mapError((cause) =>
        syncRefused({
          category: "conflict",
          detail: "Cannot observe planned native Skill locations",
          cause,
        }),
      ),
    );
    return {
      ...artifact,
      nativeLocations: nativeLocations.map((unit) =>
        unit.ownership === "absent" ? { ...unit, state: "created" as const } : unit,
      ),
      ...(version === undefined ? {} : { version }),
    };
  });

const subagentSyncArtifact = (args: {
  readonly ref: SubagentExtensionRef;
  readonly location: WorkspaceLocationService;
}): Effect.Effect<JobStepArtifact, never, never> =>
  Effect.sync(() => {
    const version = registryVersion(args.ref);
    return {
      path: args.ref.subagent.name,
      scope: args.location.scope,
      ...(version === undefined ? {} : { version }),
      change: "updated",
    };
  });

/**
 * Reconciling an MCP server means re-running its install operation: a server
 * is realized into each agent's native configuration rather than into a
 * canonical tree, so there is nothing to copy into place. Settings are
 * skipped because a sweep never changes what the workspace declared, and the
 * run is non-interactive because reconciliation must not stop to prompt.
 */
const buildMcpServerSyncOperation = ({
  manager,
  ref,
  sourceKey,
  force,
  transitionLabel,
  nativeLocations,
  scope,
  adapter,
  entryJustPublished,
}: {
  readonly manager: McpServerManagerService;
  readonly ref: McpServerExtensionRef;
  readonly sourceKey: Option.Option<McpSourceKey>;
  readonly force: boolean;
  readonly transitionLabel: string;
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly scope: WorkspaceLocationService["scope"];
  readonly adapter: StepFailureConversionService;
  /** The caller published this connection's entry just before running the step. */
  readonly entryJustPublished: boolean;
}): PlannedJobStep<SyncStepRequirements | McpConnectionInstallRequirements> => {
  const target = targetFromRef(ref);
  const lifecycleWarnings = extensionRefLifecycleWarnings(ref);
  const registryLifecycle = extensionRefRegistryLifecycle(ref);
  return {
    key: toStepKey(target),
    ...(ref.refType === "workspace" ? {} : { exposureRefs: [ref] }),
    label: transitionLabel,
    artifact: {
      path: nativeLocations[0]?.address.path ?? target.name,
      scope,
      change: "updated",
      nativeLocations,
    },
    ...(lifecycleWarnings.length === 0
      ? { readiness: "ready" as const }
      : { readiness: "warn" as const, warnMessage: lifecycleWarnings.join("; ") }),
    ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
    ...(ref.refType === "workspace" || !force ? {} : { acquisitionRefs: [ref] }),
    run: manager
      .installConnection({
        name: "install-mcp-server",
        args: {
          ref,
          ...Option.match(sourceKey, { onNone: () => ({}), onSome: (key) => ({ sourceKey: key }) }),
          nonInteractive: true,
          force,
          ...(entryJustPublished ? { entryJustPublished: true } : {}),
        },
      })
      .pipe(Effect.mapError(adapter.toStepFailure)),
  };
};

/** The resolved configured entry this feature derives for one desired node. */
type ResolvedDesiredRef =
  | ResolvedConfiguredEntry<ExtensionRef>
  | {
      readonly ref: ExtensionRef;
      readonly versionRange: Option.Option<never>;
    };

/** Everything resolving one configured entry can fail with. */
type ConfiguredEntryResolutionFailure = Effect.Error<ReturnType<typeof resolveConfiguredSkill>>;

/** Everything resolving one configured entry reads. */
export type ConfiguredEntryResolutionRequirements =
  | FileSystem.FileSystem
  | RegistryClientFactory
  | Path.Path
  | ReleaseAgePosture
  | Scope.Scope
  | SourceHostProviders
  | WorkspaceCatalog
  | WorkspaceLocation
  | WorkspaceRecords
  | SettingsReader
  | LockfileReader
  | DesiredStateReader;

/**
 * Resolve one desired node's configured entry, annotating the failure with
 * the node and the canonical observation that made resolution necessary, so
 * the blocker states the same fact lint reports for the node. The kernel's
 * rendering of the failure supplies its category, sentence, and recoveries;
 * the annotation adds only the node and the fact.
 */
const resolveDesiredNodeRef = (
  node: DesiredExtensionNode & { readonly source: string },
  observation: CanonicalObservation,
  releaseAgeEvaluation: ConfiguredReleaseAgePolicy,
): Effect.Effect<ResolvedDesiredRef, OperationRefused, ConfiguredEntryResolutionRequirements> => {
  const annotate = <A>(
    effect: Effect.Effect<
      A,
      ConfiguredEntryResolutionFailure,
      ConfiguredEntryResolutionRequirements
    >,
  ) =>
    effect.pipe(
      Effect.mapError((cause) => {
        const rendered = kernelFailureToStepFailure(cause);
        return syncRefused({
          category: rendered.category,
          detail: `${node.type} ${node.name}: ${rendered.detail}; ${canonicalObservationFactText(node, observation)}`,
          ...(rendered.suggestions === undefined || rendered.suggestions.length === 0
            ? {}
            : { suggestions: rendered.suggestions }),
          cause,
        });
      }),
    );
  // The node is selected within the graph's effective constraint, never
  // within the range one declaring route happens to carry.
  const range = Result.isSuccess(node.constraint)
    ? node.constraint.success.range
    : Option.none<VersionRange>();
  switch (node.type) {
    case "skill":
      return annotate(resolveConfiguredSkill(node.name, node.source, releaseAgeEvaluation, range));
    case "mcp-server":
      return annotate(
        resolveConfiguredMcpServer(node.name, node.source, releaseAgeEvaluation, range),
      );
    case "subagent":
      return annotate(
        resolveConfiguredSubagent(node.name, node.source, releaseAgeEvaluation, range),
      );
    case "rule":
      return annotate(resolveConfiguredRule(node.name, node.source, releaseAgeEvaluation, range));
    case "hook":
      return annotate(resolveConfiguredHook(node.name, node.source, releaseAgeEvaluation, range));
    case "knowledge":
      return annotate(
        resolveConfiguredKnowledge(node.name, node.source, releaseAgeEvaluation, range),
      );
    case "pack":
      return annotate(resolveConfiguredPack(node.name, node.source, releaseAgeEvaluation, range));
  }
};

/**
 * Everything a collected materialize step may require at execution time: the
 * feature's own step requirements plus what a projection participant declares
 * when currency is judged by reading a unit back.
 */
type MaterializeStepRequirements =
  SyncStepRequirements | ProjectionParticipantRequirements | McpConnectionInstallRequirements;

/**
 * What one materialize collection reports to the plan assembler: the steps it
 * built, the names the cleanup sweep must treat as expected, and the
 * release-age evidence the plan carries.
 */
export interface CollectedMaterializeSteps {
  /** Selected subjects whose local evidence cannot support materialization assessment. */
  readonly unassessed?: ReadonlyArray<{
    readonly type: ExtensionType;
    readonly name: string;
    readonly reason: string;
  }>;
  /** Whether the desired graph was complete enough for cleanup to run. */
  readonly cleanupSafe: boolean;
  readonly preparedHookProjection?: PreparedHookProjection;
  readonly preparedRulePlans?: Effect.Success<ReturnType<RuleManagerService["prepareProjection"]>>;
  readonly preparedKnowledgePlans?: Effect.Success<
    ReturnType<KnowledgeManagerService["prepareProjection"]>
  >;
  readonly ruleProjection: NativeProjectionOptions;
  readonly knowledgeProjection: NativeProjectionOptions;
  readonly knowledgeMayChange: boolean;
  readonly serialMaterialization: boolean;
  /** The names the cleanup sweep must treat as expected, from the whole graph. */
  readonly expectedNames: ExpectedProjectionNames;
  readonly releaseAge: ReleaseAgeOperationEvidence;
  /**
   * Physical inventories used to judge currency in this planning phase, with
   * their native detail, for a caller that rechecks them before it writes.
   * Empty when the caller asked for presence-only inventories.
   */
  readonly inventoryObservations: ReadonlyArray<{
    readonly type: DesiredExtensionNode["type"];
    readonly options: { readonly agents?: ReadonlyArray<string> };
    readonly inventory: ExtensionInventory;
  }>;
  readonly steps: ReadonlyArray<PlannedJobStep<MaterializeStepRequirements>>;
}

/** The current workspace's no-option desired-state evaluation. */
type CurrentDesiredStateEvaluation = Effect.Success<
  ReturnType<DesiredStateReaderService["evaluate"]>
>;

interface MaterializeStepCollectionArgs {
  /** Assess present local sources only; never resolve or restore unavailable content. */
  readonly localOnly?: boolean;
  readonly selection?: SyncSelection;
  readonly desiredState?: DesiredStateGraph;
  /** The settings document `desiredState` was derived from, when it is a proposal. */
  readonly settings?: Settings;
  /** Desired agent set for membership preflight before settings are committed. */
  readonly configuredAgents?: ReadonlyArray<string>;
  readonly packRecovery?: ConfiguredPackRecovery;
  /** Enabled transitions require at least one compatible configured runtime. */
  readonly requireSubagentSupport?: boolean;
  /**
   * `presence` when the caller discards `inventoryObservations`: currency
   * reads only each item's presence and paths, so no native detail is
   * inspected and no inventory is returned for a later freshness check.
   */
  readonly inventories?: "observed" | "presence";
  /**
   * The selected subject's usable observation, made earlier in this read
   * phase by a caller that judges the subject's tree again later in the
   * phase: a Hook whose projected outcomes it then selects, or a Rule or
   * Knowledge subject whose contributors the shared projection exposure
   * selects again. It stands in for observing a Hook here, and a Rule or
   * Knowledge subject only while its inventory lists it as installed, so
   * that no prepared projection takes the subject out of that selection.
   */
  readonly settledSubject?: AcceptedCanonicalObservation;
  /**
   * The MCP connections whose settings entry the caller's settings writer
   * publishes, under the connection's own name, as the last `axm.json` write
   * before it runs these steps in the same closure settlement under the
   * workspace transition lock. Their install does not set again an entry
   * equal to the one it reads live.
   */
  readonly publishedMcpEntries?: ReadonlyArray<string>;
  readonly adapter: StepFailureConversionService;
}

/**
 * Collect the per-extension materialize steps for one sync.
 *
 * The signature is declared rather than inferred. An inferred one publishes
 * the assembled object literal's structure and expands the sync policy failure
 * union into every package that contributes a failure to it — including
 * packages this one does not declare, whose `.d.ts` references then resolve to
 * `any` under `skipLibCheck` and collapse the whole channel.
 */
export const collectMaterializeSteps = (
  args: MaterializeStepCollectionArgs &
    (
      | { readonly currentEvaluation?: undefined }
      | {
          /**
           * The committed workspace's current no-option desired-state
           * evaluation, made earlier in the caller's owner call. It is both
           * the desired state planned and the prior state compared against,
           * so it never accompanies a proposal or a recovery graph.
           */
          readonly currentEvaluation: CurrentDesiredStateEvaluation;
          readonly desiredState?: undefined;
          readonly settings?: undefined;
          readonly packRecovery?: undefined;
        }
    ),
): Effect.Effect<
  CollectedMaterializeSteps,
  SyncPolicyFailure,
  | CodingAgentRepository
  | ConfiguredEntryResolutionRequirements
  | FileSystem.FileSystem
  | HookManager
  | PackManager
  | KnowledgeManager
  | McpServerManager
  | McpConnectionInstallRequirements
  | Path.Path
  | ProjectionParticipantRequirements
  | RuleManager
  | SkillManager
  | SubagentManager
  | WorkspaceLocation
  | SettingsReader
  | DesiredStateReader
> =>
  Effect.gen(function* () {
    const packManager = yield* PackManager;
    const mcpManager = yield* McpServerManager;
    const skillManager = yield* SkillManager;
    const subagentManager = yield* SubagentManager;
    const ruleManager = yield* RuleManager;
    const hookManager = yield* HookManager;
    const knowledgeManager = yield* KnowledgeManager;
    const agentRepo = yield* CodingAgentRepository;
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const desiredStateReader = yield* DesiredStateReader;
    const records = yield* WorkspaceRecords;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const providers = yield* SourceHostProviders;
    const unassessed: Array<{ type: ExtensionType; name: string; reason: string }> = [];
    // Passive assessment cannot select Registry releases and has no mutation
    // override flag. Keep the shared resolver's policy conservative without
    // requiring the CLI's mutation-only posture service.
    const releaseAgeEvaluation = yield* args.localOnly === true
      ? makeConfiguredReleaseAgePolicy().pipe(Effect.provideService(ReleaseAgePosture, "enforce"))
      : makeConfiguredReleaseAgePolicy();
    const configuredMcpServerEntries =
      args.settings === undefined
        ? yield* settings.entries("mcp-server")
        : settingsEntries["mcp-server"].entries(args.settings);
    const configuredAgents = args.configuredAgents ?? (yield* settings.configuredAgents);
    const desiredState =
      args.packRecovery?.graph ??
      args.desiredState ??
      args.currentEvaluation?.graph ??
      (yield* desiredStateReader.graph());
    const previousAgentIds = new Set(
      args.configuredAgents === undefined ? configuredAgents : yield* settings.configuredAgents,
    );
    const proposedAgentIds = new Set(configuredAgents);
    const directoryRoutes = { skill: new Set<string>(), subagent: new Set<string>() };
    if (configuredAgents.some((id) => !previousAgentIds.has(id))) {
      const prior = { skill: new Set<string>(), subagent: new Set<string>() };
      const proposed = { skill: new Set<string>(), subagent: new Set<string>() };
      prior.skill.add(yield* resolveNativeReferent(path.join(location.baseDir, ".agents/skills")));
      for (const agent of yield* agentRepo.all) {
        if (!previousAgentIds.has(agent.id) && !proposedAgentIds.has(agent.id)) continue;
        for (const kind of ["skill", "subagent"] as const) {
          for (const reader of yield* agent.resolveNativeReadLocations({
            workspaceRoot: location.baseDir,
            scope: location.scope,
            kind,
          })) {
            if (reader.declaration.shape !== "directory") continue;
            const physical = yield* resolveNativeReferent(reader.path);
            if (previousAgentIds.has(agent.id)) prior[kind].add(physical);
            if (proposedAgentIds.has(agent.id)) proposed[kind].add(physical);
          }
        }
      }
      for (const physical of proposed.skill)
        if (!prior.skill.has(physical)) directoryRoutes.skill.add(physical);
      for (const physical of proposed.subagent)
        if (!prior.subagent.has(physical)) directoryRoutes.subagent.add(physical);
    }
    // The committed workspace's current evaluation, made at most once in this
    // call, where the comparison with it is first needed.
    const currentEvaluation =
      args.currentEvaluation === undefined
        ? yield* Effect.cached(desiredStateReader.evaluate())
        : Effect.succeed(args.currentEvaluation);
    const priorMcpGraph = (yield* currentEvaluation).graph;
    if (unresolvedPackRoutes(priorMcpGraph).length > 0) {
      directoryRoutes.skill.clear();
      directoryRoutes.subagent.clear();
    }
    const desiredActivation = (ref: ExtensionRef): boolean =>
      desiredState.nodes.some(
        (node) => node.type === ref.type && node.name === targetFromRef(ref).name && node.enabled,
      );
    const selection = args.selection ?? { target: Option.none(), types: [] };
    const problems = scopedProblems(desiredState, selection);
    // A Pack whose routes cannot be established leaves the selection's
    // membership unknown, so nothing in it can be planned unless recovery
    // re-acquires that Pack. A problem about one identified extension blocks
    // that extension's closure alone; its evidence travels with the step.
    const routeBlockers = problems.filter((problem) => {
      if (desiredProblemSubject(problem).kind !== "pack") return false;
      const name = recoverableExternalPackName(desiredState, problem);
      return name === undefined || args.packRecovery?.packNames.has(name) !== true;
    });
    if (routeBlockers.length > 0) {
      return yield* syncRefused({
        category: "conflict",
        detail: `Cannot reconcile the selected incomplete desired extension graph: ${desiredStateProblemsText(routeBlockers)}`,
        suggestions: [
          {
            description: "Inspect workspace facts",
            invocation: { command: ["lint"], arguments: [] },
          },
        ],
      });
    }
    const subjectBlockers = (node: DesiredExtensionNode) =>
      problems.filter((problem) => {
        const subject = desiredProblemSubject(problem);
        return (
          subject.kind === "extension" && subject.type === node.type && subject.name === node.name
        );
      });
    const packRecoverySteps = args.packRecovery?.steps ?? [];
    if (
      Option.isSome(selection.target) &&
      selectedDesiredNodes(desiredState, selection).length === 0
    ) {
      return yield* syncRefused({
        category: "not_found",
        detail: `No desired extension nodes matched ${selection.target.value}`,
      });
    }

    const recoveryTargets = new Set(
      (args.packRecovery?.refs ?? []).map((ref) => toStepKey(targetFromRef(ref))),
    );
    const recoveringPacks = new Set(
      desiredState.nodes
        .filter((node) => node.type === "pack" && args.packRecovery?.packNames.has(node.name))
        .map((node) => desiredPackageKey(node.identity)),
    );
    const selectable = selectedDesiredNodes(desiredState, selection)
      .filter(isSourcedDesiredExtension)
      .filter((node) => !recoveryTargets.has(`${node.type}:${node.name}`))
      // Recovery owns these member transitions, including held or blocked
      // selections with no refs. Preserve explicit graph-conflict rows.
      .filter(
        (node) =>
          subjectBlockers(node).length > 0 ||
          !node.origins.some(
            (origin) => origin.type === "pack" && recoveringPacks.has(origin.pack.fqn),
          ),
      )
      .filter((node) => node.type !== "pack" || !args.packRecovery?.packNames.has(node.name));
    const problemBlocked = selectable.flatMap((node) => {
      const problems = subjectBlockers(node);
      return problems.length === 0 ? [] : [{ node, problems }];
    });
    const problemSteps = problemBlocked.map(
      ({ node, problems }): PlannedJobStep<MaterializeStepRequirements> => ({
        readiness: "error",
        key: `${node.type}:${node.name}`,
        label: node.name,
        errorMessage: desiredStateProblemsText(problems),
      }),
    );
    const selected = selectable.filter((node) => subjectBlockers(node).length === 0);
    // Every node of a type judges currency against the same physical inventory
    // in this planning phase. Keep the shared read local to this invocation.
    const observedInventories = args.inventories !== "presence";
    const inventoryOptions = (type: DesiredExtensionNode["type"]) =>
      configuredAgents.length > 0 &&
      (type === "skill" || type === "mcp-server" || type === "subagent")
        ? { agents: configuredAgents }
        : {};
    const inventories = new Map(
      yield* Effect.forEach([...new Set(selected.map((node) => node.type))], (type) =>
        Effect.gen(function* () {
          const read = yield* Effect.cached(
            records.getExtensionInventory(type, {
              ...inventoryOptions(type),
              details: observedInventories,
            }),
          );
          return [type, read] as const;
        }),
      ),
    );
    const lockfileReader = yield* LockfileReader;
    // The handed observation of this node, when it stands in for observing it.
    const settledObservation = (node: DesiredExtensionNode) =>
      Effect.gen(function* () {
        const settled = args.settledSubject;
        if (
          settled === undefined ||
          (node.type !== "hook" && node.type !== "rule" && node.type !== "knowledge") ||
          settled.observation.status !== "usable" ||
          settled.desired.type !== node.type ||
          settled.desired.name !== node.name
        )
          return Option.none<AcceptedCanonicalObservation>();
        const accepted = yield* lockfileReader.acceptedEntry(node.type, node.name);
        if (Option.getOrUndefined(accepted) !== settled.accepted)
          return Option.none<AcceptedCanonicalObservation>();
        if (node.type !== "hook") {
          // A Rule or Knowledge subject the inventory does not list as
          // installed rematerializes, and nothing judges its tree again. A
          // failed inventory read is replayed where currency reads it.
          const read = inventories.get(node.type);
          const inventory = read === undefined ? undefined : yield* Effect.result(read);
          if (
            inventory === undefined ||
            Result.isFailure(inventory) ||
            installedInventoryItem(inventory.success, node) === undefined
          )
            return Option.none<AcceptedCanonicalObservation>();
        }
        return Option.some<AcceptedCanonicalObservation>({ ...settled, desired: node });
      });
    const phaseReader = {
      ...desiredStateReader,
      graph: (options) =>
        options === undefined ? Effect.succeed(desiredState) : desiredStateReader.graph(options),
    } satisfies typeof desiredStateReader;
    const evaluated = yield* Effect.forEach(
      selected,
      (node) =>
        Effect.gen(function* () {
          // One observation per node judges this phase; the usable ref and
          // the blocker below both read it rather than observing again. An
          // observation taken here also resolves its usable package from the
          // manifest it read; one settled earlier is resolved below.
          const { canonical, usableCanonical } = yield* settledObservation(node).pipe(
            Effect.flatMap(
              Option.match({
                onNone: () =>
                  Effect.map(observeDesiredUsableCanonical(node), ({ observed, usable }) => ({
                    canonical: observed,
                    usableCanonical: Effect.succeed(usable),
                  })),
                onSome: (settled) =>
                  Effect.succeed({
                    canonical: settled,
                    usableCanonical: usableAcceptedCanonicalFrom(settled),
                  }),
              }),
            ),
          );
          const { observation, accepted } = canonical;
          if (observation.status === "constraint-mismatch") {
            // `axm update` names the extension by its accepted package, or by
            // its desired identity when nothing registry-owned is accepted.
            const acceptedOwner = accepted?.identity.owner;
            const fqn =
              accepted === undefined || acceptedOwner === undefined
                ? desiredPackageKey(node.identity)
                : `${acceptedOwner}/${toExtensionTypePlural(node.type)}/${accepted.identity.name}`;
            return yield* syncRefused({
              category: "conflict",
              detail: acceptedResolutionIncompatibleText(
                makeExtensionConstraintInvariantFact(node, observation),
              ),
              suggestions: [acceptedResolutionIncompatibleRecovery(fqn)],
            });
          }
          if (accepted !== undefined && observation.status === "wrong-origin")
            return yield* syncRefused({
              category: "conflict",
              detail: `${node.type} ${node.name}: configured source differs from accepted authority; explicitly reinstall or change source before syncing`,
            });
          if (
            accepted !== undefined &&
            (observation.status === "corrupt" ||
              observation.status === "incomplete" ||
              observation.status === "materialization-mismatch")
          ) {
            return yield* syncRefused({
              category: "conflict",
              detail: `${node.type} ${node.name}: present package content differs from the accepted resolution; repeat its install to restore accepted content before syncing`,
            });
          }
          const forceCanonical = observation.status !== "usable";
          if (args.localOnly === true && forceCanonical) {
            const reason = canonicalObservationFactText(node, observation);
            unassessed.push({ type: node.type, name: node.name, reason });
            return yield* syncRefused({ category: "validation", detail: reason });
          }
          const resolved = yield* Effect.gen(function* () {
            const usable = yield* usableCanonical;
            if (Option.isSome(usable)) {
              return { ref: usable.value.ref, versionRange: Option.none(), restoresAccepted: true };
            }
            if (accepted !== undefined) {
              const immutable = yield* acceptedResolutionRef({
                type: node.type,
                name: node.name,
                desired: node,
              });
              if (Option.isSome(immutable)) {
                return {
                  ref: immutable.value,
                  versionRange: Option.none(),
                  restoresAccepted: true,
                };
              }
            }
            if (
              args.localOnly === true &&
              node.identity.authority !== "workspace" &&
              node.identity.authority !== "bundled"
            ) {
              const reason =
                "Local assessment cannot resolve an external source without accepted local authority";
              unassessed.push({ type: node.type, name: node.name, reason });
              return yield* syncRefused({ category: "validation", detail: reason });
            }
            return {
              ...(yield* resolveDesiredNodeRef(node, observation, releaseAgeEvaluation)),
              restoresAccepted: false,
            };
          });
          let ref = resolved.ref;
          if (
            forceCanonical &&
            accepted !== undefined &&
            (ref.refType === "git-hosted" || ref.refType === "http")
          ) {
            const acceptedGitRef = ref;
            const files = yield* providers.fetch(acceptedGitRef).pipe(
              Effect.mapError((cause) =>
                syncRefused({
                  category: "conflict",
                  detail: `Cannot restore ${node.type} ${node.name} from its accepted ${acceptedGitRef.refType === "http" ? "HTTP artifacts" : `Git commit ${acceptedGitRef.gitCommitSha}`}`,
                  cause,
                }),
              ),
            );
            ref = {
              ...acceptedGitRef,
              location: toFileLocation(files.directory),
            } satisfies ExtensionRef;
          }
          const inventoryRead = inventories.get(node.type);
          const subagentSourceRoot =
            ref.type !== "subagent"
              ? undefined
              : yield* acquiredFilesForRef(ref, "on-disk").pipe(
                  Effect.flatMap((files) =>
                    Option.isSome(files)
                      ? Effect.succeed(files.value.directory)
                      : ref.refType === "registry"
                        ? forceCanonical
                          ? providers.fetch(ref).pipe(Effect.map((source) => source.directory))
                          : Effect.succeed(undefined)
                        : Effect.succeed(fromFileLocation(ref.location)),
                  ),
                  Effect.mapError((cause) =>
                    syncRefused({
                      category: "conflict",
                      detail: `Cannot inspect known Subagent source for ${node.name}`,
                      cause,
                    }),
                  ),
                );
          // One judge for every node, MCP included: the projection decides
          // currency from decoded native values, whatever route declared it.
          const materializationObservation = yield* observeMaterializationCurrency({
            location,
            records,
            ...(inventoryRead === undefined ? {} : { inventory: yield* inventoryRead }),
            node,
            ...(node.type === "mcp-server"
              ? { mcpServerEntry: configuredMcpServerEntries[node.name] }
              : {}),
            configuredAgentIds: configuredAgents,
            agents: agentRepo,
            subagents: subagentManager,
            resolvedRef: ref,
            ...(subagentSourceRoot === undefined ? {} : { subagentSourceRoot }),
            fs,
            path,
          });
          const agentOutcomes = materializationObservation.agentOutcomes;
          if (
            args.requireSubagentSupport === true &&
            node.type === "subagent" &&
            node.enabled &&
            agentOutcomes !== undefined &&
            agentOutcomes.length > 0 &&
            !agentOutcomes.some(
              (outcome) => outcome.outcome === "projected" || outcome.outcome === "current",
            )
          ) {
            return yield* syncRefused({
              category: "validation",
              detail: `No configured runtime can realize subagent ${node.name}: ${agentOutcomes.map((outcome) => `${outcome.agentId}: ${outcome.reason}`).join("; ")}`,
            });
          }
          const materialize =
            observation.status !== "usable" ||
            (node.enabled && !materializationObservation.current);
          const releaseAge = configuredReleaseAge(resolved);
          const previousVersion =
            accepted === undefined ? null : (lockEntryVersion(accepted) ?? null);
          const proposedVersion =
            ref.refType === "registry" || ref.refType === "workspace" ? ref.version : null;
          const transition = {
            type: node.type,
            name: node.name,
            previous:
              accepted === undefined
                ? null
                : {
                    source: {
                      kind: accepted.source.type,
                      identity: desiredPackageKey(node.identity),
                      locator: printSourceParams(lockEntryToSourceParams(accepted)),
                    },
                    version: previousVersion,
                  },
            proposed: {
              source: {
                kind: ref.source.type,
                identity: desiredPackageKey(node.identity),
                locator:
                  ref.source.type === "registry"
                    ? ref.source.location.href
                    : printSourceParams(ref.source),
              },
              version: proposedVersion,
            },
            observedReason:
              observation.status !== "usable" ? observation.status : "stale-projection",
            downgrade:
              accepted === undefined
                ? false
                : previousVersion === null || proposedVersion === null
                  ? null
                  : semver.gt(previousVersion, proposedVersion),
          } satisfies MaterializationTransition;
          return {
            ref,
            restoresAccepted: resolved.restoresAccepted,
            nativeLocations: materializationObservation.nativeLocations,
            ...(materializationObservation.targets === undefined
              ? {}
              : { targets: materializationObservation.targets }),
            agentOutcomes: agentOutcomes?.map((outcome) =>
              materialize && node.enabled && outcome.outcome === "current"
                ? { ...outcome, outcome: "projected" as const }
                : outcome,
            ),
            force: forceCanonical,
            materialize,
            transition,
            transitionLabel: materializationTransitionLabel(transition),
            releaseAge,
          };
        }).pipe(
          Effect.result,
          Effect.map((result) => ({ node, result })),
        ),
      { concurrency: 16 },
    ).pipe(Effect.provideService(DesiredStateReader, phaseReader));
    const reconciled = evaluated.flatMap(({ node, result }) =>
      Result.isSuccess(result) ? [{ ...result.success, node }] : [],
    );
    const transitionsByUnit = new Map(
      reconciled.map(({ ref, transition }) => [toStepKey(targetFromRef(ref)), transition]),
    );
    // Refs that restore the accepted resolution the planning observation
    // judged, rather than a first resolution of the configured source.
    const restoringAccepted = new Set(
      reconciled.flatMap(({ ref, restoresAccepted }) =>
        restoresAccepted ? [toStepKey(targetFromRef(ref))] : [],
      ),
    );
    const failures = evaluated.flatMap(({ node, result }) =>
      Result.isFailure(result) ? [{ node, failure: result.failure }] : [],
    );
    // With nothing reconcilable in the selection, the first blocker is the
    // operation's own refusal; beside reconcilable work it is a blocked step.
    if (args.localOnly !== true && !reconciled.some((entry) => entry.materialize)) {
      const blocked = problemBlocked[0];
      if (blocked !== undefined) {
        return yield* syncRefused({
          category: "conflict",
          detail: `Cannot reconcile ${blocked.node.type} ${blocked.node.name}: ${desiredStateProblemsText(blocked.problems)}`,
          suggestions: [
            {
              description: "Inspect workspace facts",
              invocation: { command: ["lint"], arguments: [] },
            },
          ],
        });
      }
      if (failures[0] !== undefined) return yield* Effect.fail(failures[0].failure);
    }
    const blockedSteps = failures.map(
      ({ node, failure }): PlannedJobStep<MaterializeStepRequirements> => ({
        readiness: "error",
        key: `${node.type}:${node.name}`,
        label: node.name,
        errorMessage: args.adapter.toStepFailure(failure).detail,
      }),
    );

    type Reconciled<TRef extends ExtensionRef> = {
      readonly agentOutcomes?: ReadonlyArray<ConfiguredAgentOutcome> | undefined;
      readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
      /** Planned whole-file writes a Subagent reconciliation reports. */
      readonly targets?: ReadonlyArray<JobStepArtifactTarget>;
      readonly ref: TRef;
      readonly force: boolean;
      readonly materialize: boolean;
      readonly transitionLabel: string;
      readonly releaseAge?: {
        readonly holdbacks: ReleaseAgeOperationEvidence["holdbacks"];
        readonly bypasses: ReleaseAgeOperationEvidence["bypasses"];
      };
    };
    const skillRefs: Array<Reconciled<SkillExtensionRef>> = [];
    const packRefs: Array<Reconciled<PackRef>> = [];
    const mcpServerRefs: Array<
      Reconciled<McpServerExtensionRef> & {
        readonly sourceKey: Option.Option<McpSourceKey>;
        readonly entryJustPublished: boolean;
      }
    > = [];
    const subagentRefs: Array<Reconciled<SubagentExtensionRef>> = [];
    const ruleRefs: Array<Reconciled<RuleExtensionRef>> = [];
    const hookRefs: Array<Reconciled<HookExtensionRef>> = [];
    const knowledgeRefs: Array<Reconciled<KnowledgeExtensionRef>> = [];
    for (const item of reconciled) {
      switch (item.ref.type) {
        case "skill":
          skillRefs.push({
            ref: item.ref,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
        case "mcp-server":
          mcpServerRefs.push({
            ref: item.ref,
            sourceKey: desiredMcpSourceKey(item.node.identity),
            // The install sets the entry under the ref's server name.
            entryJustPublished:
              item.ref.server.name === item.node.name &&
              args.publishedMcpEntries?.includes(item.node.name) === true,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
        case "subagent":
          subagentRefs.push({
            ref: item.ref,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            agentOutcomes: item.agentOutcomes,
            ...(item.targets === undefined ? {} : { targets: item.targets }),
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
        case "rule":
          ruleRefs.push({
            ref: item.ref,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
        case "hook":
          hookRefs.push({
            ref: item.ref,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
        case "knowledge":
          knowledgeRefs.push({
            ref: item.ref,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
        case "pack":
          packRefs.push({
            ref: item.ref,
            force: item.force,
            materialize: item.materialize,
            transitionLabel: item.transitionLabel,
            nativeLocations: item.nativeLocations,
            ...(item.releaseAge === undefined ? {} : { releaseAge: item.releaseAge }),
          });
          break;
      }
    }

    // Inline connections are desired-state nodes like any other; the settings
    // entry supplies only the transport the node's identity does not carry.
    const inlineMcpServerSteps = yield* Effect.forEach(
      selectedDesiredNodes(desiredState, selection).filter(
        (node) => node.type === "mcp-server" && node.authority === "inline" && node.enabled,
      ),
      (node) =>
        Effect.gen(function* () {
          const entry = configuredMcpServerEntries[node.name];
          const { inspections, current, nativeLocations } = yield* inspectDesiredMcpServer({
            nativeDirectoryInputs: location.nativeDirectoryInputs,
            workspaceRoot: location.baseDir,
            scope: location.scope,
            agentIds: configuredAgents,
            node,
            entry,
            canonicalPaths: [],
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, fs),
            Effect.provideService(Path.Path, path),
          );
          if (current) return Option.none<PlannedJobStep<MaterializeStepRequirements>>();
          const blocked = inspections.filter(
            (inspection) => inspection.status === "blocked" || inspection.status === "unverified",
          );
          if (blocked.length > 0) {
            return Option.some<PlannedJobStep<MaterializeStepRequirements>>({
              key: `${SYNC_RECOVERY_IDS.inlineMcpCollision}:${node.name}`,
              label: `mcp-server ${node.name}`,
              readiness: "error",
              errorMessage: blocked
                .map((inspection) => `${inspection.agentId}: ${inspection.reason ?? "blocked"}`)
                .join("; "),
            });
          }
          if (entry === undefined || entry.kind !== "inline") {
            return Option.none<PlannedJobStep<MaterializeStepRequirements>>();
          }
          return Option.some(
            buildInlineMcpServerSyncOperation({
              name: node.name,
              entry,
              agentIds: configuredAgents,
              inspectionWarnings: inspections.flatMap((inspection) =>
                inspection.status === "drift"
                  ? [
                      `${inspection.agentId}: drift${
                        inspection.fields.length > 0 ? ` (${inspection.fields.join(", ")})` : ""
                      }`,
                    ]
                  : [],
              ),
              location,
              adapter: args.adapter,
              nativeLocations,
            }),
          );
        }),
      { concurrency: 16 },
    ).pipe(
      Effect.map((steps) => steps.flatMap((step) => (Option.isSome(step) ? [step.value] : []))),
    );
    const disabledMcpSteps = yield* Effect.forEach(
      selectedDesiredNodes(desiredState, selection).filter(
        (node) => node.type === "mcp-server" && !node.enabled,
      ),
      (node) =>
        Effect.gen(function* () {
          const { inspection, withdrawal } = yield* inspectDisabledMcpServerForWithdrawal({
            nativeDirectoryInputs: location.nativeDirectoryInputs,
            workspaceRoot: location.baseDir,
            scope: location.scope,
            agentIds: configuredAgents,
            node: { ...node, enabled: false },
            entry: configuredMcpServerEntries[node.name],
            canonicalPaths: [],
          });
          if (inspection.current) return [];
          const removal = {
            workspaceRoot: location.baseDir,
            nativeDirectoryInputs: location.nativeDirectoryInputs,
            scope: location.scope,
            serverName: node.name,
            disableOnly: true,
          };
          // The preview plans from what the inspection just observed in this
          // read; the step's run resolves and reads its targets live again.
          const preview = yield* previewMcpServerWithdrawal(yield* withdrawal);
          const failures = preview.filter((outcome) => outcome._tag === "failed");
          if (failures.length > 0)
            return [
              {
                key: `mcp-server:disable:${node.name}`,
                label: `disable mcp-server ${node.name}`,
                readiness: "error",
                errorMessage: failures.map((outcome) => outcome.reason).join("; "),
              } satisfies PlannedJobStep<MaterializeStepRequirements>,
            ];
          const nativeLocations = preview.flatMap((outcome) =>
            (outcome.targets ?? []).flatMap((target) =>
              target.nativeLocation === undefined ? [] : [target.nativeLocation],
            ),
          );
          return [
            {
              key: `mcp-server:disable:${node.name}`,
              label: `disable mcp-server ${node.name}`,
              readiness: "ready",
              artifact: {
                path: nativeLocations[0]?.address.path ?? node.name,
                scope: location.scope,
                change: "updated",
                nativeLocations,
              },
              run: removeMcpServerFromAgents(configuredAgents, removal).pipe(
                Effect.flatMap((outcomes) => {
                  const failed = outcomes.filter((outcome) => outcome._tag === "failed");
                  if (failed.length > 0)
                    return Effect.fail(
                      syncRefused({
                        category: "conflict",
                        detail: failed.map((outcome) => outcome.reason).join("; "),
                      }),
                    );
                  return Effect.succeed({
                    result: "success" as const,
                    message: `Disabled MCP server ${node.name}`,
                    artifact: {
                      path: nativeLocations[0]?.address.path ?? node.name,
                      scope: location.scope,
                      change: "updated" as const,
                      nativeLocations: outcomes.flatMap((outcome) =>
                        (outcome.targets ?? []).flatMap((target) =>
                          target.nativeLocation === undefined ? [] : [target.nativeLocation],
                        ),
                      ),
                    },
                  });
                }),
                Effect.mapError(args.adapter.toStepFailure),
              ),
            } satisfies PlannedJobStep<MaterializeStepRequirements>,
          ];
        }),
    ).pipe(Effect.map((steps) => steps.flat()));
    const validateAcceptedLocalMaterialization = (ref: ExtensionRef) =>
      Effect.gen(function* () {
        if (ref.refType !== "local") return;
        const target = targetFromRef(ref);
        if (!restoringAccepted.has(toStepKey(target))) return;
        const proposed = desiredState.nodes.find(
          (node) => node.type === target.type && node.name === target.name,
        );
        const canonical = yield* acceptedCanonicalObservation({
          type: target.type,
          name: target.name,
          ...(proposed === undefined ? {} : { desired: proposed }),
        }).pipe(
          Effect.mapError((cause) =>
            syncRefused({
              category: "conflict",
              detail: `Cannot verify the accepted local package for ${target.type} ${target.name}`,
              cause,
            }),
          ),
        );
        if (Option.isNone(canonical)) return;
        if (canonical.value.accepted?.source.type !== "path") return;
        if (canonical.value.observation.status !== "usable") {
          return yield* syncRefused({
            category: "conflict",
            detail: `Cannot restore ${target.type} ${target.name} from its accepted local package: the available source does not reproduce the accepted content`,
            suggestions: [
              {
                description:
                  "Restore the accepted source bytes, or explicitly update the extension to accept the changed source.",
              },
            ],
          });
        }
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.provideService(Path.Path, path),
      );
    const skillMaterializeStep = ({ ref, force, transitionLabel }: Reconciled<SkillExtensionRef>) =>
      Effect.gen(function* () {
        const buildArtifact = () =>
          Effect.gen(function* () {
            if (!desiredActivation(ref))
              return {
                path: ref.skill.name,
                scope: location.scope,
                change: "updated" as const,
                nativeLocations: [],
              };
            return yield* skillSyncArtifact({
              ref,
              agentRepo,
              fs,
              ...(args.configuredAgents === undefined
                ? {}
                : { materializationAgentIds: configuredAgents }),
              path,
              location,
              settings,
            });
          });
        const artifact = yield* buildArtifact();
        return {
          ...buildMaterializeOperation(skillManager, {
            nativeInsertionEligiblePaths: directoryRoutes.skill,
            toStepFailure: args.adapter.toStepFailure,
            ref,
            desiredActivation: desiredActivation(ref),
            validateMaterialized: () => validateAcceptedLocalMaterialization(ref),
            force,
            label: transitionLabel,
            message: `Synced skill ${ref.skill.name}`,
            buildArtifact: ({ materialization }) => {
              const { observation } = materialization;
              const first = observation.targets[0];
              if (first === undefined || observation.nativeLocations === undefined) {
                const preview = desiredActivation(ref) ? buildArtifact() : Effect.succeed(artifact);
                return preview.pipe(
                  Effect.map((current) => ({
                    ...current,
                    ...(observation.nativeLocations === undefined
                      ? {}
                      : { nativeLocations: observation.nativeLocations }),
                  })),
                );
              }
              const version = registryVersion(ref);
              return Effect.succeed({
                path: first.path,
                scope: location.scope,
                change: "updated" as const,
                agents: observation.agents,
                targets: observation.targets.map((target) => ({
                  ...target,
                  change: "updated" as const,
                })),
                nativeLocations: observation.nativeLocations,
                ...(version === undefined ? {} : { version }),
              });
            },
          }),
          artifact,
        } satisfies PlannedJobStep<MaterializeStepRequirements>;
      });
    const subagentMaterializeStep = ({
      ref,
      force,
      transitionLabel,
      nativeLocations,
      agentOutcomes,
      targets,
    }: Reconciled<SubagentExtensionRef>) => {
      const plannedTargets = desiredActivation(ref) ? (targets ?? []) : [];
      // A replaced whole file loses its hand edit, so the step says so.
      const replaced = plannedTargets
        .filter((target) => target.lastWrite === "modified")
        .map((target) => `Replaced ${target.path}, which was modified since AXM last wrote it`);
      const operation = buildMaterializeOperation(subagentManager, {
        warnings: replaced,
        nativeInsertionEligiblePaths: directoryRoutes.subagent,
        toStepFailure: args.adapter.toStepFailure,
        ref,
        desiredActivation: desiredActivation(ref),
        validateMaterialized: () => validateAcceptedLocalMaterialization(ref),
        force,
        label: transitionLabel,
        message: `Synced subagent ${ref.subagent.name}`,
        buildArtifact: ({ materialization }) =>
          subagentSyncArtifact({ ref, location }).pipe(
            Effect.map((artifact) => ({
              ...artifact,
              ...(materialization.observation.agentOutcomes === undefined
                ? {}
                : { agentOutcomes: materialization.observation.agentOutcomes }),
              ...(materialization.observation.nativeLocations === undefined
                ? {}
                : {
                    nativeLocations: materialization.observation.nativeLocations,
                  }),
            })),
          ),
      });
      return {
        ...(agentOutcomes === undefined ? {} : { agentOutcomes }),
        ...operation,
        artifact: {
          path:
            (desiredActivation(ref) ? nativeLocations[0]?.address.path : undefined) ??
            ref.subagent.name,
          scope: location.scope,
          change: "updated",
          ...(agentOutcomes === undefined ? {} : { agentOutcomes }),
          ...(plannedTargets.length === 0 ? {} : { targets: plannedTargets }),
          nativeLocations: desiredActivation(ref) ? nativeLocations : [],
          ...(desiredActivation(ref) && nativeLocations.length === 0 && ref.refType === "registry"
            ? {
                references: [
                  {
                    path: ref.subagent.name,
                    state: "unknown" as const,
                    reason:
                      "Native output locations depend on source content that has not been observed in this planning phase.",
                  },
                ],
              }
            : {}),
        },
      } satisfies PlannedJobStep<MaterializeStepRequirements>;
    };
    const knowledgeMaterializeStep = ({
      ref,
      force,
      transitionLabel,
    }: Reconciled<KnowledgeExtensionRef>) =>
      buildMaterializeOperation(knowledgeManager, {
        toStepFailure: args.adapter.toStepFailure,
        ref,
        desiredActivation: desiredActivation(ref),
        validateMaterialized: () => validateAcceptedLocalMaterialization(ref),
        force,
        label: transitionLabel,
        message: `Synced knowledge ${ref.knowledge.name}`,
      });

    const skillSteps = yield* Effect.forEach(
      skillRefs.filter(({ materialize }) => materialize),
      skillMaterializeStep,
      { concurrency: 16 },
    );

    const changedHooks = [
      ...hookRefs
        .filter(({ materialize, ref }) => materialize && desiredActivation(ref))
        .map(({ ref }) => ref),
      ...(args.packRecovery?.refs ?? []).filter(
        (ref): ref is HookExtensionRef => ref.type === "hook" && desiredActivation(ref),
      ),
    ];
    const priorHookGraph = (yield* currentEvaluation).graph;
    const addedHookRoutes = new Set(
      configuredAgents.filter((agent) => !previousAgentIds.has(agent)),
    );
    const preparedHookProjection =
      changedHooks.length === 0
        ? undefined
        : yield* hookManager.prepareProjection(changedHooks, {
            configuredAgents,
            desiredGraph: desiredState,
          });
    const priorAuthority = yield* agentOutputAuthorityFrom(currentEvaluation);
    const changedRules = [
      ...ruleRefs
        .filter(({ materialize, ref }) => materialize && desiredActivation(ref))
        .map(({ ref }) => ref),
      ...(args.packRecovery?.refs ?? []).filter(
        (ref): ref is RuleExtensionRef => ref.type === "rule" && desiredActivation(ref),
      ),
    ];
    const changedKnowledge = [
      ...knowledgeRefs
        .filter(({ materialize, ref }) => materialize && desiredActivation(ref))
        .map(({ ref }) => ref),
      ...(args.packRecovery?.refs ?? []).filter(
        (ref): ref is KnowledgeExtensionRef => ref.type === "knowledge" && desiredActivation(ref),
      ),
    ];
    const ruleProjection: NativeProjectionOptions = {
      priorAuthority,
      configuredAgents,
      desiredGraph: desiredState,
      nativeInsertionEligibleNames: new Set(
        unresolvedPackRoutes(priorHookGraph).length > 0
          ? []
          : changedRules
              .filter(
                (ref) =>
                  desiredReachability(priorHookGraph, { type: "rule", name: ref.rule.name })
                    .decision === "not-reached",
              )
              .map((ref) => ref.rule.name),
      ),
      nativeInsertionEligibleAgentIds:
        unresolvedPackRoutes(priorHookGraph).length > 0 ? new Set() : addedHookRoutes,
    };
    const knowledgeProjection: NativeProjectionOptions = {
      priorAuthority,
      configuredAgents,
      desiredGraph: desiredState,
      nativeInsertionEligibleNames: new Set(
        unresolvedPackRoutes(priorHookGraph).length > 0
          ? []
          : changedKnowledge
              .filter(
                (ref) =>
                  desiredReachability(priorHookGraph, {
                    type: "knowledge",
                    name: ref.knowledge.name,
                  }).decision === "not-reached",
              )
              .map((ref) => ref.knowledge.name),
      ),
      nativeInsertionEligibleAgentIds:
        unresolvedPackRoutes(priorHookGraph).length > 0 ? new Set() : addedHookRoutes,
    };
    const preparedRulePlans =
      changedRules.length === 0
        ? undefined
        : yield* ruleManager.prepareProjection(changedRules, ruleProjection);
    const preparedKnowledgePlans =
      changedKnowledge.length === 0
        ? undefined
        : yield* knowledgeManager.prepareProjection(changedKnowledge, knowledgeProjection);
    const inventoryObservations = observedInventories
      ? (yield* Effect.forEach([...inventories], ([type, read]) =>
          Effect.map(Effect.result(read), (result) =>
            Result.isSuccess(result)
              ? [{ type, options: inventoryOptions(type), inventory: result.success }]
              : [],
          ),
        )).flat()
      : [];
    return {
      ...(args.localOnly === true ? { unassessed } : {}),
      ...(preparedHookProjection === undefined ? {} : { preparedHookProjection }),
      ...(preparedRulePlans === undefined ? {} : { preparedRulePlans }),
      ...(preparedKnowledgePlans === undefined ? {} : { preparedKnowledgePlans }),
      ruleProjection,
      knowledgeProjection,
      // The whole-graph sweeps act on absence from the graph, so they wait
      // while any active Pack's routes are unresolved; a problem about one
      // identified extension does not stop them.
      cleanupSafe:
        unresolvedPackRoutes(desiredState).length === 0 &&
        (args.desiredState === undefined ||
          unresolvedPackRoutes(args.desiredState).length === 0 ||
          packRecoverySteps.every((step) => step.readiness !== "error")),
      knowledgeMayChange:
        (args.packRecovery?.refs.some((ref) => ref.type === "knowledge") ?? false) ||
        knowledgeRefs.some(({ materialize }) => materialize),
      serialMaterialization: packRecoverySteps.length > 0,
      inventoryObservations,
      expectedNames: expectedProjectionNames(desiredState),
      releaseAge: {
        evaluatedAt: DateTime.formatIso(releaseAgeEvaluation.evaluatedAt),
        holdbacks: normalizeReleaseAgeRecords([
          ...reconciled.flatMap((item) => item.releaseAge?.holdbacks ?? []),
          ...(args.packRecovery?.releaseAge?.holdbacks ?? []),
        ]),
        bypasses: normalizeReleaseAgeRecords([
          ...reconciled.flatMap((item) => item.releaseAge?.bypasses ?? []),
          ...(args.packRecovery?.releaseAge?.bypasses ?? []),
        ]),
      } satisfies ReleaseAgeOperationEvidence,
      steps: (
        [
          ...problemSteps,
          ...blockedSteps,
          ...packRecoverySteps,
          ...packRefs
            .filter(({ materialize }) => materialize)
            .map(({ ref, force }) =>
              buildMaterializeOperation(packManager, {
                ref,
                force,
                desiredActivation: false,
                toStepFailure: args.adapter.toStepFailure,
              }),
            ),
          ...skillSteps,
          ...mcpServerRefs
            .filter(({ materialize }) => materialize)
            .map(
              ({ ref, sourceKey, force, transitionLabel, nativeLocations, entryJustPublished }) =>
                desiredActivation(ref)
                  ? buildMcpServerSyncOperation({
                      manager: mcpManager,
                      ref,
                      sourceKey,
                      entryJustPublished,
                      nativeLocations,
                      scope: location.scope,
                      force,
                      transitionLabel,
                      adapter: args.adapter,
                    })
                  : buildMaterializeOperation(mcpManager, {
                      ref,
                      force,
                      desiredActivation: false,
                      toStepFailure: args.adapter.toStepFailure,
                    }),
            ),
          ...inlineMcpServerSteps,
          ...disabledMcpSteps,
          ...subagentRefs.filter(({ materialize }) => materialize).map(subagentMaterializeStep),
          ...ruleRefs
            .filter(({ materialize }) => materialize)
            .map(({ ref, force, transitionLabel }) =>
              buildMaterializeOperation(ruleManager, {
                toStepFailure: args.adapter.toStepFailure,
                ref,
                desiredActivation: desiredActivation(ref),
                validateMaterialized: () => validateAcceptedLocalMaterialization(ref),
                force,
                label: transitionLabel,
              }),
            ),
          ...hookRefs
            .filter(({ materialize }) => materialize)
            .map(({ ref, force, transitionLabel }) =>
              buildMaterializeOperation(hookManager, {
                toStepFailure: args.adapter.toStepFailure,
                ref,
                desiredActivation: desiredActivation(ref),
                validateMaterialized: ({ materialization }) =>
                  Effect.gen(function* () {
                    yield* validateAcceptedLocalMaterialization(ref);
                    const expected = preparedHookProjection?.acquisitions.find(
                      ({ name }) => name === ref.hook.name,
                    );
                    if (
                      expected !== undefined &&
                      Option.getOrUndefined(materialization.treeIntegrity) !==
                        expected.treeIntegrity
                    )
                      return yield* syncRefused({
                        category: "conflict",
                        detail: `Hook ${ref.hook.name} changed after projection preparation`,
                      });
                  }),
                force,
                label: transitionLabel,
              }),
            ),
          ...knowledgeRefs.filter(({ materialize }) => materialize).map(knowledgeMaterializeStep),
        ] satisfies ReadonlyArray<PlannedJobStep<MaterializeStepRequirements>>
      ).map((step) => {
        const transition = step.key === undefined ? undefined : transitionsByUnit.get(step.key);
        return transition === undefined ? step : { ...step, transitions: [transition] };
      }),
    };
  });
