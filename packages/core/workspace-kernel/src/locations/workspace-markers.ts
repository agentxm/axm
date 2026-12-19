import type { NativeReferentObservation } from "./native-inode.js";
import { isLexicallyWithin, isNotFound } from "@agentxm/host-primitives";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";
import type * as Context from "effect/Context";
import { makeTransactionObservationTable } from "./transaction-observations.js";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { ReadableFileVersions } from "./file-versions.js";

type Witness = NonNullable<Context.Service.Shape<typeof ReadableFileVersions>>;
const absentMarkers = makeTransactionObservationTable(
  () => new WeakMap<Witness, WeakMap<Path.Path, Map<string, string>>>(),
);

/** Facts supplied only while the same physical route is being admitted. */
type DirectoryObserver = (directory: string, referent: NativeReferentObservation) => void;
type MarkerStatus = "foreign" | "clear" | "missing-directory";
const status = (present: boolean): MarkerStatus => (present ? "foreign" : "clear");

const inspectWorkspaceMarkers = (
  directory: string,
  options?: {
    readonly allowRuntimeDirectory?: boolean;
    readonly publishingParent?: string;
    readonly observeDirectory?: DirectoryObserver;
  },
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const settings = path.join(directory, SETTINGS_FILENAME);
    // An access probe may succeed for a dangling link on Windows. Follow the
    // settings link before accepting a positive probe as a workspace claim.
    const settingsPresent = Effect.gen(function* () {
      if (!(yield* fs.exists(settings))) return false;
      return yield* fs.stat(settings).pipe(
        Effect.as(true),
        Effect.catchIf(isNotFound, () => Effect.succeed(false)),
      );
    });
    if (options?.allowRuntimeDirectory) return status(yield* settingsPresent);
    const runtime = path.join(directory, ".axm");
    const live = Effect.gen(function* () {
      if (yield* settingsPresent) return "foreign" as const;
      return status(yield* fs.exists(runtime));
    });
    // Publication changes its immediate directory. Its one live marker check needs no version receipt.
    if (directory === options?.publishingParent) return yield* live;
    const table = yield* absentMarkers;
    const witness = yield* ReadableFileVersions;
    if (
      table === undefined ||
      witness?.fileSystem !== fs ||
      witness.directoryEntryVersion === undefined
    )
      return yield* live;
    const directoryVersion = witness.directoryEntryVersion;
    let paths = table.get(witness);
    if (!paths) {
      paths = new WeakMap();
      table.set(witness, paths);
    }
    let absent = paths.get(path);
    if (!absent) {
      absent = new Map();
      paths.set(path, absent);
    }
    return yield* Effect.gen(function* () {
      const current = yield* directoryVersion(directory).pipe(Effect.result);
      if (current._tag === "Failure")
        return isNotFound(current.failure) ? ("missing-directory" as const) : yield* live;
      const before = current.success;
      if (before === undefined) return yield* live;
      if (absent.get(directory) === before.version) {
        if (before.referent) options?.observeDirectory?.(directory, before.referent);
        return "clear" as const;
      }
      // Only a missing entry can be reused by directory version. A dangling link's
      // referent can appear without changing this directory.
      const missing = (target: string) =>
        fs.lstat(target).pipe(
          Effect.as(false),
          Effect.catch((error) => Effect.succeed(isNotFound(error))),
        );
      if (!(yield* missing(settings))) return yield* live;
      // The settings marker is already known to be absent. Only the runtime
      // entry can still establish a conflict in this capture.
      if (!(yield* missing(runtime))) return status(yield* fs.exists(runtime));
      const after = yield* directoryVersion(directory).pipe(Effect.orElseSucceed(() => undefined));
      if (!after || before.version !== after.version) return yield* live;
      if (after.referent) options?.observeDirectory?.(directory, after.referent);
      absent.set(directory, after.version);
      return "clear" as const;
    }).pipe(Effect.withSpan("axm.native.observe-workspace-markers"));
  });

export const hasForeignWorkspaceMarker = (
  directory: string,
  options?: { readonly allowRuntimeDirectory?: boolean; readonly publishingParent?: string },
) => inspectWorkspaceMarkers(directory, options).pipe(Effect.map((value) => value === "foreign"));

/** A physical route cannot contain markers below a missing directory.
 * Walk only this admission's physical route. A future admission starts again at its root. */
export const hasForeignMarkerOnRoute = (
  root: string,
  parent: string,
  owner: string,
  observeDirectory?: DirectoryObserver,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    if (root === parent || !isLexicallyWithin(path, root, parent, { windowsPrefix: true }))
      return false;
    let directory = root;
    for (const entry of path.relative(root, parent).split(path.sep).filter(Boolean)) {
      directory = path.join(directory, entry);
      if (directory === owner) continue;
      const state = yield* inspectWorkspaceMarkers(directory, {
        publishingParent: parent,
        ...(observeDirectory ? { observeDirectory } : {}),
      });
      if (state !== "clear") return state === "foreign";
    }
    return false;
  });
