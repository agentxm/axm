/**
 * Skills extension kind: what the lifecycle feature and the application consume.
 *
 * @experimental All exports from this module are unstable and may change without notice.
 * @packageDocumentation
 */

export { SkillDefinitionInvalid, SkillMaterializationFailed } from "./errors.js";
export {
  buildCompanionPackagesSection,
  planSkillInstall,
  planSkillInstallationStep,
  type SkillInstallIntent,
} from "./lifecycle/install/plan.js";
/** The source provenance a Git-hosted skill's install artifact reports. */
export { gitHostedSkillArtifactSource } from "./lifecycle/application/artifact.js";
/** Read-only native artifact admission shared with setup previews. */
export { inspectSkillAgentArtifact } from "./materialization.js";
export {
  BundledAxmSkillAsset,
  installBundledAxmSkill,
  planBundledAxmSkillInstall,
} from "./lifecycle/install/bundled.js";
export { parseSkillUninstallRequest, planSkillUninstall } from "./lifecycle/uninstall/plan.js";
