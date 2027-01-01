export type { FileStore } from "./file-store.js";
export { makeMemoryFileSystem } from "./memory-file-system.js";
export { withoutNativeIo } from "./native-io-guard.js";
export { makeNativeFileStore } from "./native-file-store.js";
export { layerScopedTempDirectories } from "./scoped-temp-directories.js";
export { snapshotTree } from "./tree-snapshot.js";
export {
  WORKSPACE_PROTECTED_STATE,
  snapshotProtectedState,
  type ProtectedStateSnapshot,
} from "./protected-state.js";
export {
  FileSystemRecorder,
  layerRecordingFileSystem,
  makeRecordingFileSystem,
  type FileSystemRecording,
} from "./recording-file-system.js";
