/** Shared host operations. Observation has its own work-observation entry. */
export { isNotFound, readFileStringIfPresent } from "./absence.js";
export {
  type AtomicWriteFailure,
  type FilePublication,
  type WriteFileAtomicOptions,
  sweepStaleAtomicWriteTemps,
  writeFileAtomic,
  writeFilePreservingIdentity,
} from "./atomic-write.js";
export { resolveAxmCacheRoot, resolveAxmCacheRootPure } from "./cache-root.js";
export {
  REDACTED_SECRET,
  collectSensitiveStrings,
  redactCredentialText,
  redactCredentialValue,
} from "./credential-redaction.js";
export { axmBooleanEnabled, ciEnabled, envOption, envWithDefault, isCI } from "./environment.js";
export { fromFileLocation, toFileLocation } from "./file-location.js";
export { sha512Integrity } from "./integrity.js";
export { isLoopbackHostname } from "./loopback.js";
export { isLexicallyWithin, isRelativeWithin } from "./path-containment.js";
export {
  OperationRequestBudget,
  type OperationRequestBudgetService,
  makeOperationRequestBudget,
} from "./request-budget.js";
export {
  AXM_DIR_NAME,
  osHomeDirectory,
  resolveUserAxmHome,
  resolveUserAxmHomePure,
  resolveUserHome,
} from "./user-home.js";
export { withoutLocalGitEnvironment } from "./git-environment.js";
export { NetworkDisabled } from "./network-policy.js";
