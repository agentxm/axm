import type {
  AcceptedResolutionWriter,
  DesiredStateGraph,
  DesiredStateWriter,
  ExtensionTargetFor,
  LockfileReader,
  McpSourceKey,
  ManagedOutputRowChange,
  SettingsWriter,
  WorkspaceLocation,
} from "../workspace-state/index.js";
/**
 * Per-extension-type manager service tags and the materialization facts each
 * manager reports.
 *
 * Plan-building features require a manager through its tag without depending
 * on the module that implements it. Every tag pins the facts type its manager
 * carries from a materialization to the settings and lockfile writes that
 * follow it in the same closure, so nothing travels through state the layer
 * keeps alive between calls.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect";
import type * as Option from "effect/Option";
import * as Context from "effect/Context";

import type {
  CanonicalMaterializationRequirements,
  HashedMaterializationFacts,
  ManagerRequirements,
  MaterializationFacts,
  MaterializationObservation,
} from "./manager-contract.js";
import type { ExtensionManagerFailure } from "./errors.js";
import type {
  CodingAgentRepository,
  ObservedProjectionPlans,
  ProjectionPlan,
} from "../projection/index.js";
import type {
  AcceptedContentObservation,
  AgentOutputStatus,
  JobStepArtifactTarget,
  JobStepResult,
  Operation,
} from "../operations/index.js";
import type { FootprintRecorder, WorkspaceTransactionScope } from "../settlement/index.js";
import type { McpAuth, McpBinding, McpDistribution } from "../agent-adapters/index.js";
import type { ParsedManifestSource } from "@agentxm/extension-content";
import type {
  ProjectionDigest,
  TreeIntegrity,
  WorkspaceOperations,
} from "../workspace-state/index.js";
import type { CapturedManifest } from "../workspace-state/index.js";
import type { NativeLocationOutcome } from "../locations/index.js";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import type {
  HookConfigurationValues,
  HookManifest,
} from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import type { KnowledgeExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/knowledge";
import type { McpServerExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import type { PackRef } from "@agentxm/extension-model/unstable/extensions/refs/pack";
import type { RuleExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/rule";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import type { SubagentExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/subagent";
import type {
  AuthorMaterialization,
  InstallMaterialization,
  SynchronizeMaterialization,
  UninstallMaterialization,
  NativeProjectionOptions,
  ObservedProjectionPlansCall,
} from "./ports/transition-materialization.js";

// -----------------------------------------------------------------------------
// Per-type materialization facts
// -----------------------------------------------------------------------------

/** What a skill materialization observed. */
export interface SkillMaterializationFacts extends MaterializationFacts {
  /** The realized Skill body directory, when the operation materialized its content. */
  readonly skillSrcPath?: string;
}

/**
 * What an MCP server materialization observed. A withdrawal also reports which
 * shared registry resolution its lockfile entry may release.
 */
export interface McpServerMaterializationFacts extends MaterializationFacts {
  readonly removal: Option.Option<{
    readonly resolutionKey: Option.Option<string>;
    readonly retainShared: boolean;
  }>;
  /**
   * The manifest text the observation that kept an accepted tree read, and its
   * decode; present only when the install wrote nothing and that observation
   * found the tree usable.
   */
  readonly capturedManifest?: Option.Option<CapturedManifest>;
}

/** What a Pack materialization observed: the acquired content identity alone. */
export interface PackMaterializationFacts {
  readonly treeIntegrity: Option.Option<TreeIntegrity>;
}

// -----------------------------------------------------------------------------
// Service tags
// -----------------------------------------------------------------------------

export interface SkillManagerService
  extends
    InstallMaterialization<
      SkillExtensionRef,
      SkillMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    AuthorMaterialization<
      SkillExtensionRef,
      SkillMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    SynchronizeMaterialization<
      SkillExtensionRef,
      SkillMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<SkillExtensionRef>,
      SkillMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    > {
  readonly materializeDeactivate: (args: {
    readonly target: ExtensionTargetFor<SkillExtensionRef>;
  }) => Effect.Effect<SkillMaterializationFacts, ExtensionManagerFailure, ManagerRequirements>;
}

export class SkillManager extends Context.Service<SkillManager, SkillManagerService>()(
  "@agentxm/workspace-kernel/materialization/managers/SkillManager",
) {}

/**
 * What installing one MCP connection is asked to do.
 *
 * @experimental This API is unstable and may change without notice.
 */
interface InstallMcpServerOperationArgs {
  /** Eligibility for canonical package parent cleanup only; never native entry authority. */
  readonly nativeInsertionEligible?: boolean;
  /** Explicit authoring/install authority to select a unique distribution. Never set by sync. */
  readonly authorizeDistributionSelection?: boolean;
  readonly ref: McpServerExtensionRef;
  /**
   * The source closure the connection joins, when the caller already settled
   * it. Absent, the closure of the requested package itself is used.
   */
  readonly sourceKey?: McpSourceKey;
  /** Local connection identity and exact agent-native MCP key. */
  readonly localName?: string;
  readonly force: boolean;
  /** Explicit connection declaration; absent when realizing inherited or authored state. */
  readonly declaration?: { readonly name: string; readonly versionRange: Option.Option<string> };
  /** When true, enforce strict policy for MCP sync outcomes. */
  readonly strictAgentSync?: Option.Option<boolean>;
  readonly distribution?: McpDistribution;
  /** Convenience selector accepted only at an authorizing installation boundary. */
  readonly distributionId?: string;
  readonly bindings?: ReadonlyArray<McpBinding>;
  readonly auth?: McpAuth;
  /**
   * Set only by a route that published this connection's settings entry,
   * under the connection's own name, as the last `axm.json` write before
   * this install in the same closure settlement under the workspace
   * transition lock: an activation, or an authored import or fork. That
   * publication leaves `axm.json` at the settings writer's fixed point, so
   * the install does not set again an entry equal to the one it reads live.
   * Every other route leaves it unset, so an unchanged entry still
   * normalizes `axm.json` there.
   */
  readonly entryJustPublished?: boolean;
  /** Sync may restore an accepted path package but cannot advance it. */
  readonly expectedTreeIntegrity?: TreeIntegrity;
}

/**
 * Add an MCP server to the workspace.
 *
 * @experimental This API is unstable and may change without notice.
 */
export type InstallMcpServerOperation = Operation<
  "install-mcp-server",
  InstallMcpServerOperationArgs
>;

/**
 * Everything installing one MCP connection reads and writes: the manager
 * requirements, the workspace records the install declares, the agents it
 * projects into. Native hosts own runtime credentials.
 */
export type McpConnectionInstallRequirements =
  | WorkspaceOperations
  | ManagerRequirements
  | FootprintRecorder
  | SettingsWriter
  | DesiredStateWriter
  | AcceptedResolutionWriter
  | LockfileReader
  | CodingAgentRepository
  | WorkspaceLocation;

export interface McpConnectionManagerService
  extends
    InstallMaterialization<
      McpServerExtensionRef,
      McpServerMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    AuthorMaterialization<
      McpServerExtensionRef,
      McpServerMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    SynchronizeMaterialization<
      McpServerExtensionRef,
      McpServerMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<McpServerExtensionRef>,
      McpServerMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    > {
  readonly materializeDeactivate: (args: {
    readonly target: ExtensionTargetFor<McpServerExtensionRef>;
  }) => Effect.Effect<McpServerMaterializationFacts, ExtensionManagerFailure, ManagerRequirements>;
  /**
   * Every desired MCP connection's agent output status, judged from the
   * desired-state graph (or a proposed one) rather than from raw settings.
   */
  readonly agentOutputStatuses: (
    state: "projected" | "current",
    proposedGraph?: DesiredStateGraph,
    /** Only these connections, when a change concerns some rather than all. */
    selection?: { readonly names: ReadonlyArray<string> },
  ) => Effect.Effect<
    ReadonlyArray<AgentOutputStatus>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  /**
   * Install one connection: acquire its package, reconcile its credentials,
   * record its settings entry and accepted resolution, and project it into
   * every configured agent. Every surface that installs an MCP connection
   * reaches the installation through this member.
   */
  readonly installConnection: (
    op: InstallMcpServerOperation,
  ) => Effect.Effect<JobStepResult, ExtensionManagerFailure, McpConnectionInstallRequirements>;
}

export class McpConnectionManager extends Context.Service<
  McpConnectionManager,
  McpConnectionManagerService
>()("@agentxm/workspace-kernel/materialization/managers/McpConnectionManager") {}

export interface SubagentManagerService
  extends
    InstallMaterialization<
      SubagentExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    AuthorMaterialization<
      SubagentExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    SynchronizeMaterialization<
      SubagentExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<SubagentExtensionRef>,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    > {
  readonly materializeDeactivate: (args: {
    readonly target: ExtensionTargetFor<SubagentExtensionRef>;
  }) => Effect.Effect<HashedMaterializationFacts, ExtensionManagerFailure, ManagerRequirements>;
  /** Package-specific coverage, distinct from the catalog's generic host capability. */
  readonly agentOutputStatusesForRef: (
    ref: SubagentExtensionRef,
    state: "projected" | "current",
    options?: {
      readonly sourceRoot?: string;
      readonly configuredAgents?: ReadonlyArray<string>;
      readonly validateDestinations?: boolean;
    },
  ) => Effect.Effect<
    ReadonlyArray<AgentOutputStatus>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly projectionObservation: (
    ref: SubagentExtensionRef,
    options?: {
      readonly sourceRoot?: string;
      readonly parsedManifest?: ParsedManifestSource;
      readonly configuredAgents?: ReadonlyArray<string>;
      /** Membership after a withdrawal, independent of the readers of the current row. */
      readonly remainingAgents?: ReadonlyArray<string>;
      /**
       * Refuse, before observing, a planned file AXM has no record of
       * writing, from the package this call loads.
       */
      readonly validateDestinations?: boolean;
    },
  ) => Effect.Effect<
    {
      readonly present: boolean;
      readonly current: boolean;
      readonly agentOutputStatuses: ReadonlyArray<AgentOutputStatus>;
      readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
      readonly retainedRows?: ReadonlyArray<ManagedOutputRowChange>;
      /** Planned file writes with how each replaced file compares with AXM's last write. */
      readonly targets?: ReadonlyArray<JobStepArtifactTarget>;
    },
    ExtensionManagerFailure,
    ManagerRequirements
  >;
}

export class SubagentManager extends Context.Service<SubagentManager, SubagentManagerService>()(
  "@agentxm/workspace-kernel/materialization/managers/SubagentManager",
) {}

type ManagerObservedProjectionPlans = ObservedProjectionPlans<
  ExtensionManagerFailure,
  ManagerRequirements
>;

/**
 * Prepare prospective contributors' plans in one owner call: the manager
 * observes every plan as its pre-write refusal, then hands that observation to
 * `use` with what the preparation verified.
 */
type ObservedPrepareProjectionCall<TRef, Prepared> = <A, E, R>(
  refs: ReadonlyArray<TRef>,
  options: NativeProjectionOptions | undefined,
  use: (prepared: Prepared) => Effect.Effect<A, E, R>,
) => Effect.Effect<A, ExtensionManagerFailure | E, ManagerRequirements | R>;

export interface RuleManagerService
  extends
    InstallMaterialization<
      RuleExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    AuthorMaterialization<
      RuleExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    SynchronizeMaterialization<
      RuleExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<RuleExtensionRef>,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    > {
  readonly materializeDeactivate: (args: {
    readonly target: ExtensionTargetFor<RuleExtensionRef>;
  }) => Effect.Effect<HashedMaterializationFacts, ExtensionManagerFailure, ManagerRequirements>;
  readonly aggregateProjectionObservation: Effect.Effect<
    MaterializationObservation,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  /**
   * The input-only generation of this kind's region in the planned
   * instruction target, as the next reconciliation computes it.
   */
  readonly regionGeneration: Effect.Effect<
    ProjectionDigest,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly prepareProjection: (
    refs: ReadonlyArray<RuleExtensionRef>,
    options?: NativeProjectionOptions,
  ) => Effect.Effect<
    ReadonlyArray<ProjectionPlan<void, ExtensionManagerFailure, ManagerRequirements>>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly observedPrepareProjection: ObservedPrepareProjectionCall<
    RuleExtensionRef,
    ManagerObservedProjectionPlans
  >;
  /** The plans of {@link observedProjectionPlans}, without handing over their observation. */
  readonly projectionPlans: (
    options?: NativeProjectionOptions,
  ) => Effect.Effect<
    ReadonlyArray<ProjectionPlan<void, ExtensionManagerFailure, ManagerRequirements>>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly observedProjectionPlans: ObservedProjectionPlansCall<
    ExtensionManagerFailure,
    ManagerRequirements
  >;
}

export class RuleManager extends Context.Service<RuleManager, RuleManagerService>()(
  "@agentxm/workspace-kernel/materialization/managers/RuleManager",
) {}

/** Hook contributors verified during preparation, before they enter the lockfile. */
export interface PreparedHookProjection {
  readonly plans: ReadonlyArray<ProjectionPlan<void, ExtensionManagerFailure, ManagerRequirements>>;
  readonly agentOutputStatuses: ReadonlyArray<AgentOutputStatus>;
  readonly acquisitions: ReadonlyArray<{
    readonly name: string;
    readonly treeIntegrity: TreeIntegrity;
  }>;
}

/**
 * The Hook writer routes one preparation resolved, handed back to the manager
 * that issued them inside its caller's own call. Opaque: only that manager
 * reads them, and any other manager resolves the routes itself.
 */
export interface PreparedHookWriterRoutes {
  readonly _tag: "PreparedHookWriterRoutes";
}

/** A local decode or the identity of a pinned Registry decode retained by this planning segment. */
type PreparedHookManifest =
  | { readonly name: string; readonly packageRoot: string; readonly manifest: HookManifest }
  | { readonly name: string; readonly registryContentKey: string };

export interface HookManagerService
  extends
    InstallMaterialization<
      HookExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    AuthorMaterialization<
      HookExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    SynchronizeMaterialization<
      HookExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<HookExtensionRef>,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    > {
  readonly materializeDeactivate: (args: {
    readonly target: ExtensionTargetFor<HookExtensionRef>;
  }) => Effect.Effect<HashedMaterializationFacts, ExtensionManagerFailure, ManagerRequirements>;
  readonly prepareProjection: (
    refs: ReadonlyArray<HookExtensionRef>,
    options?: NativeProjectionOptions,
  ) => Effect.Effect<PreparedHookProjection, ExtensionManagerFailure, ManagerRequirements>;
  readonly observedPrepareProjection: ObservedPrepareProjectionCall<
    HookExtensionRef,
    Omit<PreparedHookProjection, "plans"> & {
      readonly observed: ManagerObservedProjectionPlans;
      /** This call's observations of the Registry Hooks' accepted packages, for this call's caller. */
      readonly acceptedContent?: ReadonlyArray<AcceptedContentObservation>;
      /** The writer routes this call resolved, for this call's caller. */
      readonly writerRoutes?: PreparedHookWriterRoutes;
      /** Manifest reads produced while preparing these Hooks. */
      readonly preparedManifests?: ReadonlyArray<PreparedHookManifest>;
    }
  >;
  readonly aggregateProjectionObservation: Effect.Effect<
    MaterializationObservation,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  /** The plans of {@link observedProjectionPlans}, without handing over their observation. */
  readonly projectionPlans: (
    options?: NativeProjectionOptions,
  ) => Effect.Effect<
    ReadonlyArray<ProjectionPlan<void, ExtensionManagerFailure, ManagerRequirements>>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly observedProjectionPlans: ObservedProjectionPlansCall<
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly agentOutputStatuses?: (
    state: "projected" | "current",
    proposedGraph?: DesiredStateGraph,
  ) => Effect.Effect<
    ReadonlyArray<AgentOutputStatus>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly agentOutputStatusesForRef?: (
    ref: HookExtensionRef,
    state: "projected" | "current",
    options?: {
      /** Proposed consumer values before the install writes the workspace declaration. */
      readonly configuration?: HookConfigurationValues;
      /** Observations of accepted packages the caller's preparation made in this same call. */
      readonly acceptedContent?: ReadonlyArray<AcceptedContentObservation>;
      /**
       * Writer routes the caller's preparation resolved in this same call,
       * taken for the same configured agents instead of resolving them again.
       */
      readonly writerRoutes?: PreparedHookWriterRoutes;
      /**
       * Manifest decodes the caller's preparation made in this same call,
       * taken for the same local root or an exact Registry identity within its original segment.
       */
      readonly preparedManifests?: ReadonlyArray<PreparedHookManifest>;
    },
  ) => Effect.Effect<
    ReadonlyArray<AgentOutputStatus>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
}

export class HookManager extends Context.Service<HookManager, HookManagerService>()(
  "@agentxm/workspace-kernel/materialization/managers/HookManager",
) {}

export interface KnowledgeSyncResult {
  readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
  readonly changed: boolean;
  readonly warnings: ReadonlyArray<string>;
  readonly artifacts: ReadonlyArray<{
    readonly path: string;
    readonly change: "created" | "updated" | "removed" | "unchanged";
    readonly mechanism?: "symlink" | "copy";
  }>;
}

export interface KnowledgeManagerService
  extends
    InstallMaterialization<
      KnowledgeExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    AuthorMaterialization<
      KnowledgeExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    SynchronizeMaterialization<
      KnowledgeExtensionRef,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<KnowledgeExtensionRef>,
      HashedMaterializationFacts,
      ExtensionManagerFailure,
      ManagerRequirements
    > {
  readonly materializeDeactivate: (args: {
    readonly target: ExtensionTargetFor<KnowledgeExtensionRef>;
  }) => Effect.Effect<HashedMaterializationFacts, ExtensionManagerFailure, ManagerRequirements>;
  readonly aggregateProjectionObservation: Effect.Effect<
    MaterializationObservation,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  /**
   * The input-only generation of this kind's region in the planned
   * instruction target, as the next reconciliation computes it.
   */
  readonly regionGeneration: Effect.Effect<
    ProjectionDigest,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly prepareProjection: (
    refs: ReadonlyArray<KnowledgeExtensionRef>,
    options?: NativeProjectionOptions,
  ) => Effect.Effect<
    ReadonlyArray<ProjectionPlan<void, ExtensionManagerFailure, ManagerRequirements>>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly observedPrepareProjection: ObservedPrepareProjectionCall<
    KnowledgeExtensionRef,
    ManagerObservedProjectionPlans
  >;
  /** The plans of {@link observedProjectionPlans}, without handing over their observation. */
  readonly projectionPlans: (
    options?: NativeProjectionOptions,
  ) => Effect.Effect<
    ReadonlyArray<ProjectionPlan<void, ExtensionManagerFailure, ManagerRequirements>>,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  readonly observedProjectionPlans: ObservedProjectionPlansCall<
    ExtensionManagerFailure,
    ManagerRequirements
  >;
  /**
   * Catalog refresh and sync open their own workspace transaction, so they
   * name the transaction scope alongside the manager's own requirements.
   */
  readonly refreshCatalog: () => Effect.Effect<
    void,
    ExtensionManagerFailure,
    ManagerRequirements | WorkspaceOperations | WorkspaceTransactionScope
  >;
  readonly sync: (options: {
    readonly dryRun: boolean;
    readonly nativeProjection?: NativeProjectionOptions;
  }) => Effect.Effect<
    KnowledgeSyncResult,
    ExtensionManagerFailure,
    ManagerRequirements | WorkspaceOperations | WorkspaceTransactionScope
  >;
}

export class KnowledgeManager extends Context.Service<KnowledgeManager, KnowledgeManagerService>()(
  "@agentxm/workspace-kernel/materialization/managers/KnowledgeManager",
) {}

export interface PackManagerService
  extends
    InstallMaterialization<
      PackRef,
      PackMaterializationFacts,
      ExtensionManagerFailure,
      CanonicalMaterializationRequirements
    >,
    AuthorMaterialization<
      PackRef,
      PackMaterializationFacts,
      ExtensionManagerFailure,
      CanonicalMaterializationRequirements
    >,
    SynchronizeMaterialization<
      PackRef,
      PackMaterializationFacts,
      ExtensionManagerFailure,
      CanonicalMaterializationRequirements
    >,
    UninstallMaterialization<
      ExtensionTargetFor<PackRef>,
      PackMaterializationFacts,
      ExtensionManagerFailure,
      CanonicalMaterializationRequirements
    > {}

export class PackManager extends Context.Service<PackManager, PackManagerService>()(
  "@agentxm/workspace-kernel/materialization/managers/PackManager",
) {}
