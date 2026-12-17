import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import * as Result from "effect/Result";
import { observedTreeMatchesAccepted } from "./canonical-observation.js";
import { canonicalSubjectDirectory, computeExtensionPathsForLayout } from "./extension-paths.js";
import { workspaceExtensionManifestCapture } from "./extension-manifest.js";
import { extensionPathSourceFromLockEntry, type LockEntry } from "./lock-entry.js";
import type { WorkspaceLayout } from "./layout.js";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type { WorkspaceRecordsService } from "./read-contracts.js";
import type { WorkspaceStateReadFailure } from "./contracts.js";

/**
 * Determine installation from the observable workspace inventory. Lock
 * presence is intentionally irrelevant.
 */
export const isObservedInstalled = (
  records: WorkspaceRecordsService,
  type: InstallableExtensionType,
  name: string,
): Effect.Effect<boolean, WorkspaceStateReadFailure, FileSystem.FileSystem | Path.Path> =>
  records.installation(type, name).pipe(Effect.map((row) => row?.installed === true));

/** One physical canonical occurrence under the current port, using the scanner's subject grammar. */
export const canonicalSubjectIsInstalled = (
  root: string,
  type: InstallableExtensionType,
  name: string,
  accepted?: LockEntry,
) =>
  Effect.gen(function* () {
    // Portable packages keep their upstream layout. The accepted tree identifies
    // that exact payload even when it contains several plugin components.
    if (accepted !== undefined && extensionPathSourceFromLockEntry(accepted).portable) {
      return (
        accepted.identity.name === name && (yield* observedTreeMatchesAccepted(root, accepted))
      );
    }
    const capture = yield* workspaceExtensionManifestCapture(root, type);
    if (Result.isFailure(capture.result) || capture.result.success.manifest.name !== name)
      return false;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return yield* fs.stat(canonicalSubjectDirectory(path.join, root, type)).pipe(
      Effect.map((info) => info.type === "Directory"),
      Effect.orElseSucceed(() => false),
    );
  });

/** An accepted row supplies only the location to check. It cannot establish installation. */
export const publishedCanonicalIsInstalled = (
  layout: WorkspaceLayout,
  type: InstallableExtensionType,
  name: string,
  accepted: LockEntry,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const source = extensionPathSourceFromLockEntry(accepted);
    const root = computeExtensionPathsForLayout(
      path.join,
      layout,
      source,
      toExtensionTypePlural(type),
      accepted.identity.name,
    ).canonicalPath;
    return yield* canonicalSubjectIsInstalled(root, type, name, accepted);
  });
