export { selectExistingWorkspaceRoot, selectedExecutionDirectory } from "./execution-directory.js";
export {
  CurrentDirectoryFacts,
  withWorkspaceDirectoryReads,
  observeDirectoryListing,
  type BeforeDirectoryListing,
  observeNativeContainerMembership,
} from "./directory-listings.js";
export { selectNativeLinkCandidates } from "./selected-directory-links.js";
export {
  admittedFileContent,
  withHeldWorkspaceDocuments,
  readNativeTextUnderWriteLock,
  readSelectedFileText,
  selectedFileTextMatches,
  wasReadUnderNativeWriteLock,
  digestAdmittedText,
  digestUsingPublication,
  preimageDigest,
  digestPublishedText,
  selectedPublicationDigests,
  type AdmittedFileContent,
} from "./admitted-file.js";
export { captureNativeDirectoryNames, type NativeDirectoryNames } from "./directory-listings.js";
export {
  withTransactionObservations,
  makeTransactionObservationTable,
} from "./transaction-observations.js";
export { ReadableFileVersions } from "./file-versions.js";
/** Physical native addresses. Identity is an observation, never ownership authority. */
export { bindPackageResource, PackageResourceInvalid } from "./package-resource.js";
export { observationViewLayer, type NativeObservationView } from "./observation-view.js";
export { nativeEntryIdentity, nativeInode } from "./native-inode.js";
export {
  NativeLocationReferenceSchema,
  NativeLocationRecordSchema,
  createNativeLocationTable,
  NativeReaderDeclarationSchema,
  type NativeReaderDeclaration,
  type NativeLocationRecord,
} from "./native-document.js";
export { NativeEntryRemoval } from "./native-entry-removal.js";
export {
  captureNativeLocationSet,
  withNativeLocationSpellings,
  type NativeLocationSet,
} from "./native-location-set.js";
export {
  NativeUnitReferenceSchema,
  nativeUnitReference,
  NativeLocationOutcomeSchema,
  combineNativeLocationOutcomes,
  isNativeMutation,
  nativeUnitKey,
  type OwnershipUnitAddress,
  type NativeLocationOutcome,
} from "./native-outcomes.js";
export {
  NativeLocationError,
  NativeResolutionRoot,
  CanonicalNativePath,
  delegateCanonicalNativePath,
  selectedRootSpelling,
  assertNativeMutationWithin,
  admitNativeMutationWithin,
  assertNoPhysicalOverlap,
  assertResolvedNoPhysicalOverlap,
  noPhysicalOverlapWith,
  pathsOverlap,
  resolveNativeEntry,
  resolveObservedNativeEntry,
  sameObservedNativeEntry,
  nativeEntryInfo,
  type ObservedNativeEntry,
  resolveNativeEntryWithin,
  resolveNativeReferent,
  resolveNativeReferentStatus,
  resolveExistingNativeSpelling,
  type NativeEntryAddress,
} from "./native-address.js";
export {
  admitAndCaptureContainerIdentity,
  applyDigestedStructuralInverse,
  applyStructuralInverse,
  admitDirectoryCreation,
  captureContainerIdentity,
  sameContainerIdentity,
  containerReceiptPath,
  matchesPublishedFile,
  matchesRecordedDirectory,
  deriveStructuralInverse,
  digestText,
  isStructuralInsertion,
  readContainerReceipts,
  updateContainerReceipts,
  updateContainerReceiptsSequence,
  verifyContainerIdentity,
  verifiedCreatedDirectories,
  type ContainerIdentity,
  type ContainerIdentityContext,
  type NativeContainerAdmission,
  type ContainerReceipt,
  type ContainerReceiptMutation,
} from "./container-receipts.js";
export {
  copiedDirectoryReceiptPath,
  captureCopiedDirectory,
  copiedDirectoryIsCurrent,
  copiedDirectoryIsCurrentAt,
  copiedDirectoryIsCurrentWith,
  copiedDirectoryCanReplaceWith,
  copiedDirectoryOwnsPath,
  readCopiedDirectory,
  readCopiedDirectoryAt,
  selectOwnedCopiedDirectory,
  unchangedCopiedFiles,
  unchangedCopiedLinks,
} from "./copied-directory.js";

export {
  resolveNativeReadLocation,
  resolveDeclaredNativeLocations,
  type NativeDirectoryInputs,
  type ResolvedNativeReadLocation,
} from "./declared-native-locations.js";
export {
  nativeAuthorityRoots,
  admittedContentAddress,
  concurrentNativeEntryReads,
  type ConcurrentNativeEntryReader,
  prepareNativeAuthorityRoots,
  assertNativeMutationWithinRoots,
  matchesRootPort,
  type NativeAuthorityRootWitness,
} from "./native-authority-roots.js";
export { validateContainedLink } from "./contained-link.js";
export { detectGitRoot, findGitRoot, isGitManaged } from "./git-root.js";
