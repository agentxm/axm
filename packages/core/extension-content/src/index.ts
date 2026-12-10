/**
 * @agentxm/extension-content public API.
 *
 * Extension content behavior shared by the AXM client and the AgentXM
 * Registry: skill and subagent content parsing, manifest resolution, archive
 * guardrails, type-specific package validation, and publish input
 * normalization. Knowledge inspection lives under `./knowledge` and the lint
 * rule catalog under `./lint`.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

export {
  AGENT_SKILLS_COMPATIBILITY_MAX_LENGTH,
  AGENT_SKILLS_DESCRIPTION_MAX_LENGTH,
  AGENT_SKILLS_FRONTMATTER_FIELDS,
  AGENT_SKILLS_NAME_MAX_LENGTH,
  AGENT_SKILLS_REFERENCE_VALIDATOR_URL,
  AGENT_SKILLS_SPECIFICATION_URL,
  AGENT_SKILLS_STANDARD_REVISION,
} from "./content/agent-skills-standard.js";
export {
  FRONTMATTER_PARSE_FALLBACK_REASON,
  FrontmatterParseFailure,
  type FrontmatterYaml,
  type FrontmatterResult,
  parseFrontmatterEffect,
  parseFrontmatterSync,
} from "./content/frontmatter.js";
export {
  type ExtractedSkillMetadata,
  type SkillFrontmatter,
  type SkillFrontmatterValidation,
  parseSkillMd,
  extractSkillMetadata,
  readSkillMetadata,
  readSkillMd,
  skillDirectoryName,
  validateSkillFrontmatter,
} from "./content/skill-content.js";
export { CurrentContentSyntax, readManifestJsonSyntax } from "./content/syntax.js";
export { type Skill } from "./content/skill-types.js";
export {
  type DecodedSubagentPackage,
  type NativeSubagentContent,
  type ResolvedSubagentImplementation,
  type SelectedSubagentImplementation,
  SubagentContentError,
  loadSubagentPackage,
  nativeSubagentFormat,
  parseNativeSubagent,
  readSubagentPackage,
  selectSubagentImplementation,
} from "./content/subagent-content.js";
export {
  CurrentArchiveWorkObserver,
  type ArchiveWorkFact,
  type ArchiveWorkObserver,
} from "./packaging/archive-observation.js";
export {
  ArchiveGuardrailError,
  type ArchiveGuardrailLimits,
  type ValidatedArchive,
  ZIP_LOCAL_SIGNATURE,
  type ZipEntry,
  checkForbiddenSourceEntries,
  defaultReadEntry,
  parseZipCentralDirectory,
  validateArchive,
} from "./packaging/archive-guardrails.js";
export {
  FilteredPackageError,
  type ValidateFilteredPackageArgs,
  validateFilteredPackage,
} from "./packaging/filtered-package-validation.js";
export {
  IngestLimitError,
  IngestUnsupportedContentTypeError,
  REGISTRY_PUBLISH_MAX_ARCHIVE_BYTES,
  REGISTRY_PUBLISH_MAX_REQUEST_BYTES,
  enforceArchiveContentType,
  enforceArchiveSizeLimit,
  enforceRequestSizeLimit,
} from "./packaging/ingest-limits.js";
export {
  type NormalizePublishInputArgs,
  type PublishArchiveInput,
  type PublishInput,
  normalizePublishInput,
} from "./packaging/input-normalization.js";
export {
  type DeclaredPublishIdentity,
  type ExtensionManifest,
  MANIFEST_SCHEMA_BY_TYPE,
  ManifestError,
  type ManifestIdentity,
  ManifestIdentitySchema,
  type ManifestResolutionInput,
  type ResolvedManifest,
  manifestSchemaForType,
  resolveManifest,
  validateDeclaredManifestAlignment,
} from "./packaging/manifest-policy.js";
export {
  readExtensionManifest,
  readExtensionManifestCapture,
  type ParsedManifestSource,
} from "./packaging/manifest-file.js";
