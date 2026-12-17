/** Shared reconciliation policy beneath workspace feature commands. */
// Closure recipes
export { observeSatisfiedInstall } from "./extensions/satisfied-install.js";
export {
  buildAuthoredExtensionStep,
  buildInstallOperation,
  planIndividualInstall,
  buildUnchangedUpdateStep,
  buildUninstallOperation,
  classifyInstallChange,
  forecastInstallChange,
  extensionRefRegistryLifecycle,
  targetFromRef,
  installProjectionOptions,
  toLabel,
  toTypedLabel,
  toStepKey,
  type AuthoredExtensionOperationArgs,
  type InstallArtifactPresentation,
  type InstallChange,
  type RecipeRequirements,
  type UninstallRetentionPolicy,
} from "./extensions/operations.js";
export {
  configuredEntryResolutionRefused,
  INSTALL_HELD_RELEASE_POLICY,
  sourceResolutionFailureDetail,
  sourceResolutionRefused,
  type ConfiguredInstallFailure,
  type InstallStepRequirements,
  type PackRecoveryDependencyResolver,
  type ResolvedInstallRef,
  type ResolveInstallRequirements,
} from "./install-vocabulary.js";
export {
  packProjections,
  directInstallProjection,
  prepareHookProjection,
} from "./aggregate-projection-step.js";
export {
  planInstructionContributorInstall,
  prepareInstructionProjection,
} from "./instruction-contributor-install.js";
export { projectionExposureRefs } from "./projection-exposure.js";
export { buildPackMemberStep, type PackMemberRef } from "./extensions/pack-member-step.js";
export {
  unchangedResolution,
  type UnchangedResolution,
} from "./extensions/unchanged-resolution.js";
export {
  registrySourceArtifact,
  registrySourcePath,
} from "./extensions/registry-source-artifact.js";

export { syncRefused, type SyncPolicyFailure } from "./errors.js";
export {
  StepFailureConversion,
  withAdaptedStepFailures,
  type StepFailureConversionService,
} from "./step-failure-conversion.js";

export { reconcileAgentOutputs } from "./rendered-file-cleanup.js";
export {
  collectCleanupPlan,
  collectCleanupStep,
  collectHooksStep,
  collectInstructionPlan,
  collectInstructionStep,
  collectKnowledgeStep,
  makeSyncPlan,
  SYNC_PLAN_DESCRIPTION,
  SYNC_PLAN_NAME,
  SYNC_PRESENTATION,
  SYNC_RECOVERY_IDS,
  syncRecoveryIdentifiers,
  type SyncStepRequirements,
} from "./plan.js";
export {
  collectMaterializeSteps,
  recoverableExternalPackName,
  scopedProblems,
  selectedDesiredNodes,
  type CollectedMaterializeSteps,
  type ConfiguredEntryResolutionRequirements,
  type ConfiguredPackRecovery,
  type SyncSelection,
} from "./materialize.js";

export { proposeDesiredState, type DesiredStateProposal } from "./proposed-state.js";
export {
  prepareSharedProjectionExposure,
  prepareEnabledRealization,
  prepareDisabledRealization,
  realizeActivation,
  type ActivationRealization,
  type RealizationVerification,
} from "./activation.js";

export { collectUnreachableRetirement } from "./retirement.js";

export { prepareUninstallArtifact } from "./uninstall-artifact.js";

export {
  buildReconciliationClosure,
  groupRetainedPackageSteps,
  proposedPackageRefs,
  retainedPackageKeysForStep,
  type ReconciliationChild,
} from "./closure.js";

export {
  makeWorkspaceRetentionPolicy,
  exclusiveMemberRetentionPolicy,
} from "./retention-policy.js";

export {
  isKernelFailure,
  kernelFailureDetail,
  kernelFailureToStepFailure,
  renderKernelFailure,
  type KernelFailure,
} from "./failure-rendering.js";

export {
  captureRequiredNativeOutputs,
  captureNativeOutputRetention,
  validateNativeOutputPostconditions,
} from "./native-output-postconditions.js";
