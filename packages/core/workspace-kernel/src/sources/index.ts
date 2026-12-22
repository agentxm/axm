/**
 * AXM workspace source adapters.
 *
 * Provides source host providers, source resolution, identifier resolution,
 * extension discovery, multi-source pattern resolution, and git acquisition.
 * The environment-backed `SourceHostProvidersLive` layer ships separately
 * through the `./live` export.
 *
 * @experimental All exports from this module are unstable and may change without notice.
 * @packageDocumentation
 */

// Failure vocabulary
export {
  GitOperationFailed,
  SourceHostNotConfigured,
  SourceNetworkFailure,
  SourceNotResolvable,
  SourceSyntaxInvalid,
  isSourceResolutionFailure,
  sourceResolutionFailureCategory,
  type SourceResolutionFailure,
} from "./errors.js";

// Provider implementations
export {
  createGitSourceHostProvider,
  atAdvertisedGitRevision,
  pinGitLocatorSelection,
  withSharedGitDiscoveryCheckouts,
} from "./providers/git.js";
export { assessGitSelector } from "./git/selector.js";
export { withSharedAcceptedSourceAcquisitions } from "./shared-acquisitions.js";
export { bindHttpPackageRef } from "./providers/http.js";
export { createLocalSourceHostProvider } from "./providers/local.js";
export { createRemoteRegistrySourceHostProvider } from "./providers/registry/host-provider.js";

// SourceHostProviders service
export type { SourceHostProvidersService } from "./service.js";
export { SourceHostProviders, type SourceFindOptions } from "./service.js";

// Workspace catalog port (its workspace-backed Live ships through `./live`)
export { WorkspaceCatalog, WorkspaceCatalogUnavailable } from "./workspace-catalog.js";

// Official AXM skill candidate gate port (implemented by the composition root)
export {
  AxmSkillCandidateGate,
  AxmSkillGateUnavailable,
  type AxmSkillCandidateVerdict,
} from "./axm-skill-gate.js";

// Registry resolution policy port (implemented by the composition root)
export {
  RegistryResolutionPolicy,
  requiresAxmSkillProbe,
  type RegistryResolutionPolicyService,
} from "./registry-resolution-policy.js";

// Source resolver
export { resolveSource, resolveExternalLocator } from "./resolve-source.js";
export {
  resolveIdentifier,
  resolveInstalledIdentifierNameOrInput,
  type IdentifierResourceType,
} from "./resolve-identifier.js";
export {
  discoverExtensions,
  inspectExtensionDirectory,
  portableSkillName,
  type ExtensionFilter,
} from "./extension-discovery.js";
export {
  acquireExternalSource,
  findExtensionsFromSource,
  findLocalOrGitExtensionsFromSource,
  type ResolvedExtension,
} from "./extension-sources.js";

// Locator utilities

// Git acquisition
export { observeGitIgnoreInputs } from "./git/ignore-inputs.js";
export {
  getExactTag,
  getRemoteUrl,
  listRemoteRefs,
  type GitDirectoryDifference,
} from "./git/operations.js";
export {
  GitDirectoryComparison,
  type GitDirectoryComparisonService,
} from "./git/directory-comparison.js";

// Registry install targets, the login hint, and the per-registry probe record.
export { parseRegistryInstallTarget } from "./registry-install-target.js";
export { registryLoginSuggestions } from "./registry-login-suggestion.js";
export { formatRegistryProbe, type RegistryLookupProbe } from "./registry-probe.js";

export { ArtifactHttpClient, downloadHttpArtifact, httpArtifactDigest } from "./http-download.js";

export { parseWellKnownIndex, WELL_KNOWN_SCHEMA } from "./well-known-index.js";

// Dependents' inferred types name these, so their declaration emit must be
// able to; knip skips exports tagged public.
/** @public */
export type { AcquiredSourceFiles } from "./service.js";

export { RegistryContentAccess } from "./providers/registry/content-access.js";

export { PackageContentAdapters } from "./stage-package-content.js";
export { npmPackageContent } from "./npm-package-content.js";
export {
  PackageContentError,
  type PackageContent,
  type PackageContentAdapter,
  type PackageObservation,
} from "./package-content.js";

export { fetchPackage } from "./providers/package.js";
