/**
 * @agentxm/workspace-kernel/workspace-state public API.
 *
 * The workspace-state kernel: settings and lockfile authority, the workspace
 * read model, desired-state and canonical-observation vocabulary, extension
 * paths and layout, and the narrow workspace-state services (`WorkspaceLocation`,
 * readers, and writers). Extension ref and source vocabulary lives in
 * `@agentxm/extension-model`; workspace transactions live in
 * `@agentxm/workspace-kernel/settlement`; plan execution in
 * `@agentxm/workspace-kernel/planning`.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

// Settings and lockfile surfaces
export {
  type KnowledgeMap,
  type InstructionsConfig,
  type McpServerEntry,
  type Settings,
  type SkillEntry,
  type SourceHostConfig,
  SETTINGS_ENTRY_KEYS,
  SETTINGS_KNOWN_KEYS,
  SETTINGS_KEY_ORDER,
  SettingsSchema,
} from "./desired/settings/schema.js";
export { createDefaultSettings, writeSettingsAtPath } from "./desired/settings/settings.js";
export { SettingsWriteError } from "./desired/settings/errors.js";
export {
  type HookLockEntry,
  type HooksLockMap,
  type KnowledgeLockEntry,
  type Lockfile,
  type McpServerLockEntry,
  type RuleLockEntry,
  type RulesLockMap,
  type SkillLockEntry,
  type SubagentLockEntry,
  ArchiveIntegritySchema,
  HooksLockMapSchema,
  LOCKFILE_VERSION,
  LockfileSchema,
  McpServerLockEntrySchema,
  PackLockEntrySchema,
  RulesLockMapSchema,
  SkillLockEntrySchema,
} from "./desired/lockfile/schema.js";
export {
  type ProjectionDigest,
  type ProjectionKind,
  type ManagedOutputRowChange,
  type RecordedManagedOutputRow,
  type Projections,
  type ManagedOutputPath,
  PROJECTION_KINDS,
  ProjectionDigestSchema,
  ManagedOutputPathSchema,
  recordedManagedOutputRows,
  stageProjectionChanges,
} from "./desired/lockfile/projections.js";
export { emitLockfileToml } from "./desired/lockfile/toml.js";
export { parseLockfileToml } from "./desired/lockfile/toml-values.js";
export {
  commitLockfileSnapshotUpdateAtPath,
  readLockfileAtPath,
  writeLockfileAtPath,
} from "./desired/lockfile/lockfile.js";
export {
  LockfileResolvedVersionInvalid,
  LockfileValidationError,
  LockfileWriteError,
} from "./desired/lockfile/errors.js";
export { validateExactResolvedVersion } from "./desired/lockfile/resolved-version.js";

// Knowledge discovery configuration
export { type ResolvedKnowledgeDiscoveryConfig } from "./desired/discovery-config.js";

// Path safety
export { validatePathSafety, PathTraversalDetected } from "./utils/path-safety.js";

// Workspace-relative display paths
export {
  workspaceFileDisplayPath,
  settingsDisplayPath,
  lockfileDisplayPath,
  acquiredRootDisplayPath,
  acquiredDisplayPath,
  authoredDisplayPath,
  workspaceDisplayPath,
} from "./workspace/display-paths.js";

// Accepted source and package identities
export {
  gitSourceLockFields,
  pathSourceLockFields,
  portableGitSourceLockFields,
  registrySourceLockFields,
} from "./desired/lockfile/entry-fields.js";
export {
  retainedPackageKeyForRef,
  retainedPackageBindings,
  retainedBindingMatchesRef,
  selectsRetainedPackage,
  packageAddressClaimForRef,
  acceptedPackageAddressClaims,
  packageBoundaries,
  validatePackageAddressClaims,
  type PackageAddressClaim,
} from "./workspace/retained-packages.js";

// Extension path and identity vocabulary
export { ACQUIRED_EXTENSIONS_DIR, LOCK_FILENAME } from "./workspace/constants.js";
export {
  observeInstallRoot,
  type InstallRootInventory,
  type InstalledPackageEntry,
} from "./workspace/install-root.js";
export {
  acquiredExtensionDisplayPath,
  acquiredPackageRelativePath,
  BUNDLED_SKILL_OWNER,
  bundledSkillCanonicalRoot,
  computeExtensionPathsForLayout,
} from "./workspace/extension-paths.js";
export { computeSourceHash, makeSelectedSourceHash } from "./workspace/rendered-files.js";
export { computePackageContentHash, observePackageContentHash } from "./workspace/package-hash.js";
export {
  computeMaterializedTreeDigests,
  computeMaterializedTreeIntegrity,
  computeMaterializedTreeIntegrityReading,
  type WalkedFileText,
  validMaterializedRegularTreePaths,
  computeMaterializedTreeIntegrityWalking,
  preservePackageAdvice,
  verifyPackageRemoval,
  observeMaterializedTreeIntegrity,
  type CapturedTreeWalk,
  MaterializedTreeInvalid,
  TreeIntegritySchema,
  type TreeIntegrity,
} from "./workspace/materialized-tree.js";
export { sanitizeName } from "./workspace/extension-name.js";
export { computePackPathsForLayout } from "./workspace/pack-paths.js";
export { computePackManifestContentIdentity } from "./workspace/pack-manifest-content-identity.js";
export {
  decodePackManifestDocument,
  decodeAuthoredPackManifest,
  observePackManifest,
  type PackManifestObservation,
  type PackManifestsPort,
} from "./workspace/pack-manifests.js";
export {
  computeSkillPathsForLayout,
  readSkillDirectoryName,
  type SkillPathSource,
} from "./workspace/skill-paths.js";
export { skillDirectoryNameFromRead } from "./workspace/skill-paths.js";
export {
  acquisitionConfiguredEntries,
  enabledConfiguredEntries,
} from "./workspace/configured-entry.js";

// Rendering of the state and settlement failure families into the
// serialized step vocabulary.
export {
  candidateFingerprintFailedToStepFailure,
  configErrorToStepFailure,
  configFailures,
  restorationIncompleteToStepFailure,
  workspaceRestorationFailures,
  workspaceStateFailures,
  workspaceStateReadFailures,
  workspaceStateReadFailureToStepFailure,
  workspaceTransactionFailures,
  workspaceTransactionFailureToStepFailure,
} from "./step-failures.js";

// Plan-facing workspace vocabulary
export {
  AgentOutputStatusProvider,
  AgentOutputStatusUnavailable,
  resolveConfiguredExtensionObservations,
  type ConfiguredExtensionObservation,
  type AgentOutputStatusRequest,
  type AgentOutputStatusProviderService,
} from "./workspace/agent-output-status-provider.js";

// Layout and paths
export {
  DEFAULT_AUTHORED_DIRECTORIES,
  resolveAuthoredDirectories,
  resolveProjectWorkspaceLayout,
  resolveUserWorkspaceLayout,
  type WorkspaceLayout,
} from "./workspace/layout.js";
export {
  USER_WORKSPACE_DIRECTORY,
  locateWorkspace,
  resolveUserAxmHome,
  resolveUserHome,
  resolveUserWorkspaceRoot,
  type LocatedWorkspace,
} from "./workspace/paths.js";

// Managed filesystem primitives
export { createSymlink } from "./workspace/create-symlink.js";

// Deep protection of an owned value before it is shared
export { freezeWorkspaceValue } from "./desired/freeze-value.js";

// Read-model record rows + lifecycle views
export { directRowsByName, desiredRowsByName, type DirectRecordRow } from "./observed/records.js";

export {
  effectiveDesiredConstraint,
  UNCONSTRAINED_DESIRED_NODE,
  isRequiredByAnotherOrigin,
  isSourcedDesiredExtension,
  type DesiredExtensionNode,
  type DesiredExtensionOrigin,
  type DesiredConstraintConflict,
  type DesiredConstraintContributor,
  type DesiredConstraintProposal,
  type DesiredEffectiveConstraint,
  type DesiredPackMembership,
  type DesiredStateGraph,
  type DesiredStateProblem,
} from "./workspace/desired-state-graph.js";
// The explicit input view an evaluation derives from, and the pure evaluation.
export { desiredNodeKey } from "./workspace/desired-configured-identity.js";
export { evaluateDesiredState } from "./workspace/desired-state-evaluation.js";
// Evidence-bearing queries over one evaluation.
export {
  contributorSetBlockers,
  contributorSetComplete,
  desiredNodesForFqn,
  desiredProblemSubject,
  desiredReachability,
  desiredStateIdentity,
  desiredStateSettled,
  problemsAffectingPack,
  problemsAffectingSubject,
  unresolvedPackRoutes,
  unresolvedPackRoutesText,
  type DesiredContributorBlockers,
} from "./workspace/desired-state-queries.js";
// Whether desired state reaches an accepted lock row.
export {
  acceptedRowKey,
  acceptedRowReachability,
  desiredNodeReachesRow,
  desiredReachesAcceptedRow,
} from "./workspace/accepted-reachability.js";
// The typed identity a desired-graph node carries.
export {
  desiredIdentityFqn,
  desiredIdentityOfRef,
  desiredMcpSource,
  desiredMcpSourceKey,
  desiredPackageKey,
  formatDesiredIdentity,
  formatDesiredSourceAuthority,
  sameAcceptedResolution,
  sameSourceAuthority,
  sameSourceIdentity,
  type DesiredAuthority,
  type DesiredNodeIdentity,
  type DesiredSourceAuthority,
} from "./workspace/desired-identity.js";
export { packMemberSourceAuthority } from "./workspace/pack-member-source-authority.js";
export {
  desiredStateProblemText,
  desiredStateProblemsText,
  formatConstraintContributors,
  packManifestInvalidText,
  packManifestUnavailableText,
} from "./workspace/desired-state-problem-text.js";
export {
  acquiredRootStatus,
  observeCanonicalExtensionCapturing,
  capturedManifestFor,
  observeAcceptedResolution,
  observedTreeMatchesAccepted,
  selectCanonicalTreeForReuse,
  type RequestedCanonicalRef,
  type CanonicalConstraintContributor,
  type CanonicalConstraintMismatchObservation,
  type CanonicalObservation,
  type CanonicalObservationStatus,
  type CapturedManifest,
} from "./workspace/canonical-observation.js";
export {
  acceptedResolutionRef,
  acceptedPackageConflict,
  acceptedLockedResolutionRef,
  acceptedLockedCanonicalPath,
  acceptedLockedPackage,
  prepareAcceptedCanonicalTransition,
  acceptedCanonicalObservation,
  acceptedCanonicalObservationCapturing,
  acceptedCanonicalObservationWalking,
  acceptedCanonicalOwnership,
  acceptedCanonicalObservationOfKeptRoot,
  acceptedCanonicalObservationPath,
  observeDesiredCanonical,
  observeDesiredCanonicalCapturing,
  observeDesiredUsableCanonical,
  removableAcceptedCanonicalPath,
  usableAcceptedCanonical,
  usableAcceptedCanonicalCapturing,
  usableAcceptedCanonicalFrom,
  usableAcceptedCanonicalObservation,
  usableAcceptedCanonicalRef,
  type AcceptedCanonicalObservation,
  type AcceptedCanonicalOwnership,
  type AcceptedCanonicalRefError,
} from "./workspace/accepted-canonical-ref.js";
export {
  isObservedInstalled,
  observedInstallation,
  publishedCanonicalIsInstalled,
} from "./workspace/observed-installed.js";

// Configured entry vocabulary (resolution policy lives in extension-resolution)
export { resolveWorkspaceExtensionRef } from "./workspace/configured-entry-resolution/workspace-ref.js";
export {
  observeWorkspaceExtensionManifest,
  observeWorkspaceSubagentPackage,
  type WorkspaceExtensionManifest,
} from "./workspace/extension-manifest.js";

// Lock entry translation
export {
  acquiredExtensionDisplayPathFromLockEntry,
  extensionPathSourceFromLockEntry,
  lockEntryToRef,
  lockEntryToSourceParams,
  isRegistryLockEntry,
  isGitLockEntry,
  lockEntryVersion,
  registryEntrySelects,
  type LockEntry,
} from "./workspace/lock-entry.js";
export { McpSourceIdentity, McpSourceKey } from "./workspace/mcp-source-identity.js";

// Workspace read model
export type { WorkspaceReadModel } from "./observed/model-contract.js";
export { persistedWorkspaceLockfile } from "./workspace/lockfile-reader.js";
export { SCANNER_IO_CONCURRENCY, makeScannerFileSystem } from "./observed/scanners/fs-helpers.js";
export {
  matchesInventoryAgents,
  ExtensionInventoryLifecycleSchema,
  ExtensionInventoryRowSchema,
  ExtensionInventorySchema,
  type ExtensionInventory,
  type ExtensionInventoryRow,
} from "./observed/extensions/inventory.js";
export { scanAllSubagentFiles, type AgentSubagentSummary } from "./observed/discovery/index.js";
export type {
  ObservedMcpServer,
  ObservedPack,
  ObservedSkill,
  ObservedSubagent,
  WorkspaceHookRecord,
  WorkspaceKnowledgeBundleRecord,
  WorkspaceMcpServerRecord,
  WorkspacePackRecord,
  WorkspaceRuleRecord,
  WorkspaceSkillRecord,
  WorkspaceSubagentRecord,
  PackMemberBinding,
} from "./observed/extensions/index.js";
export { packMemberBindings } from "./workspace/desired-pack-members.js";

// Narrow workspace-state services

export {
  WorkspaceLocation,
  captureNativeDirectoryInputs,
  workspaceScopeState,
  workspaceScopeModel,
  type WorkspaceLocationService,
} from "./workspace/location.js";
export {
  SettingsReader,
  bindRegistrySource,
  persistedWorkspaceSettings,
  type SettingsReaderService,
} from "./workspace/settings-reader.js";
export {
  BUILT_IN_REGISTRY_NAME,
  selectRegistry,
  type SourceConfigurationSnapshot,
} from "./workspace/registry-selection.js";
export { LockfileReader } from "./workspace/lockfile-reader.js";
export { readOtherScopeState } from "./workspace/other-scope-reader.js";
export {
  captureDesiredStateInputs,
  DesiredStateReader,
  type DesiredStateReaderService,
} from "./workspace/desired-state-reader.js";
export { WorkspaceRecords, type WorkspaceRecordsService } from "./workspace/workspace-records.js";
export { ExtensionPaths } from "./workspace/extension-paths-service.js";
export { SettingsWriter, type SettingsWriterService } from "./workspace/settings-writer.js";
export {
  AcceptedResolutionWriter,
  type AcceptedResolutionWriterService,
} from "./workspace/accepted-resolution-writer.js";
export {
  DesiredStateWriter,
  type DesiredStateWriterService,
} from "./workspace/desired-state-writer.js";
export { settingsEntries, lockEntries } from "./workspace/entry-accessors.js";
export type { LockEntryByType } from "./workspace/entry-accessors.js";

export {
  type WorkspaceStateError,
  type WorkspaceStateOptions,
  type WorkspaceSettingsReadFailure,
  type WorkspaceLockfileReadFailure,
  type WorkspaceStateReadFailure,
  type WorkspaceSettingsMutationFailure,
  type WorkspaceLockfileMutationFailure,
  type WorkspaceStateMutationFailure,
  type SetPackArgs,
  type SetMcpServerArgs,
  type ExtensionTarget,
  type ExtensionTargetFor,
  type LockfileState,
  type SkillExtensionTarget,
  type PackExtensionTarget,
  type McpServerExtensionTarget,
  type SubagentExtensionTarget,
  type RuleExtensionTarget,
  type HookExtensionTarget,
  type KnowledgeExtensionTarget,
} from "./workspace/contracts.js";

// Read-model, settings-read, and lockfile-read failure families
export {
  InstallationPresenceUnknown,
  SubagentScanFailed,
  WorkspaceRootEscape,
} from "./observed/errors.js";
export {
  LockfileDecodeError,
  LockfileIoError,
  LockfileParseError,
  LockfileVersionUnsupported,
  type LockfileReadError,
} from "./desired/lockfile/errors.js";
export {
  SettingsDecodeError,
  SettingsIoError,
  SettingsParseError,
  type SettingsReadError,
} from "./desired/settings/errors.js";

// Workspace-state typed failure families
export {
  AcceptedResolutionMissing,
  CanonicalPathRemovalError,
  DesiredPackGraphIncomplete,
  InlineExtensionSourceMissing,
  InvalidAgentId,
  LockedSkillMissing,
  LockEntryEndpointConflict,
  LockEntryNameInvalid,
  PackageContentHashFailed,
  RuntimeIgnoreWriteError,
  SettingsEntryMissing,
  SupersededCanonicalRemovalFailed,
  SymlinkCreationError,
  WorkspaceLayoutError,
  WorkspaceNotInitialized,
  WorkspaceSourceInvalid,
} from "./workspace/errors.js";

export { lockEntrySemanticallyEqual, stableJson } from "./workspace/accepted-resolution-writer.js";

export {
  withDocumentRoundTripBatch,
  type DocumentRoundTripBatch,
} from "./desired/document-round-trip.js";

export {
  WorkspaceOperations,
  WorkspaceReads,
  makePreparationResource,
  withPreparationResources,
  workspaceQuery,
  prepareWorkspaceRead,
  workspaceContentQuery,
  verifyWorkspaceRead,
  withLiveWorkspaceObservations,
} from "./workspace/workspace-operations.js";
export { makeWorkspaceObservationPrerequisite } from "./workspace/read-phase.js";
export {
  type WorkspaceReadPhase,
  currentWorkspaceReadPhase,
  digestSelectedWorkspaceText,
  readWorkspaceSourceBytes,
  workspaceReadPhaseFor,
} from "./workspace/read-phase.js";
export { inspectWorkspaceKnowledgePackage } from "./workspace/knowledge-inspection.js";
export { observeConfiguredTargets } from "./workspace/selected-configured-observations.js";

export {
  readTransactionFileText,
  selectPublishedPackage,
  withPublishedPackageReads,
} from "./workspace/transaction-file-reads.js";
export { runWorkspaceTransaction } from "./workspace/transaction.js";

export { ensureWorkspaceTransientIgnores } from "./workspace/runtime-ignores.js";

export { inspectExtensionInventory } from "./workspace/inventory-inspection.js";

export { changedWorkspaceContent } from "./workspace/verified-file-reads.js";
