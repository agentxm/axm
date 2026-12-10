/** Membership and validation for the authored directories selected with this workspace. */
import { isNotFound } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import {
  captureNativeDirectoryNames,
  observeDirectoryListing,
  type BeforeDirectoryListing,
} from "../../locations/index.js";
import type { makeReadCellTable } from "../../operations/index.js";

import { isSelectedPublishedInput } from "./transaction-file-reads.js";

type Version = (directory: string) => Effect.Effect<string | undefined>;
type DirectoryRead = (directory: string) => ReturnType<FileSystem.FileSystem["readDirectory"]>;
type Versions = Pick<
  ReturnType<typeof makeReadCellTable<string | undefined, never>>,
  "read" | "existing"
>;
export interface AuthoredRootFacts {
  readonly readDirectory: DirectoryRead;
  readonly entry: FileSystem.FileSystem["lstat"];
  readonly beforeListing?: BeforeDirectoryListing;
  readonly wasSearchable?: (directory: string) => Effect.Effect<boolean>;
  readonly confirmed?: (root: string) => Effect.Effect<boolean>;
}

export const makeAuthoredDirectoryReader = (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  directoryVersion: Version | undefined,
) => {
  const directories = new Map<string, { stamp: string; entries?: string[] }>();
  let rootNamespace:
    | {
        parent: string;
        stamp: string;
        missing: Map<string, { stamp: string; error: PlatformError }>;
      }
    | undefined;
  const captureRootEntries = (parent: string) =>
    Effect.gen(function* () {
      const before = yield* (
        directoryVersion?.(parent).pipe(Effect.withSpan("axm.layout.select-root-namespace")) ??
        Effect.succeed(undefined)
      );
      if (before === undefined) return fileSystem.lstat;
      const missing = new Map<string, { stamp: string; error: PlatformError }>();
      rootNamespace = { parent, stamp: before, missing };
      return (target: string) =>
        fileSystem.lstat(target).pipe(
          Effect.tapError((error) =>
            Effect.sync(() => {
              if (path.dirname(target) === parent && isNotFound(error))
                missing.set(target, { stamp: before, error });
            }),
          ),
        );
    });
  const captureDirectory: DirectoryRead = (directory) =>
    Effect.gen(function* () {
      const { value: entries, stamp } = yield* observeDirectoryListing(
        directory,
        directoryVersion,
        fileSystem.readDirectory(directory),
        directoryVersion?.(directory).pipe(Effect.withSpan("axm.directory.version-before-list")) ??
          Effect.succeed(undefined),
      );
      if (stamp !== undefined) directories.set(directory, { stamp, entries: [...entries] });
      return entries;
    });

  return {
    select: (root: string) =>
      Effect.map(captureRootEntries(root), (entry) => ({ entry, readDirectory: captureDirectory })),
    forPhase: (versions: Versions, isActive: () => boolean): AuthoredRootFacts => {
      const selected = rootNamespace;
      if (!selected || !directoryVersion)
        return { entry: fileSystem.lstat, readDirectory: fileSystem.readDirectory };
      const current = (directory: string) =>
        versions.read(
          directory,
          directoryVersion(directory).pipe(
            Effect.withSpan(
              directory === selected.parent
                ? "axm.layout.confirm-root-namespace"
                : "axm.layout.confirm-authored-directory",
            ),
          ),
        );
      const entry = (target: string) =>
        Effect.gen(function* () {
          const missing = selected.missing.get(target);
          if (!isActive() || !missing) return yield* fileSystem.lstat(target);
          const stamp = yield* current(selected.parent);
          if (stamp === missing.stamp) return yield* Effect.fail(missing.error);
          return yield* fileSystem.lstat(target).pipe(
            Effect.tapError((error) =>
              Effect.sync(() => {
                if (stamp !== undefined && isNotFound(error))
                  selected.missing.set(target, { stamp, error });
              }),
            ),
          );
        });
      return {
        entry,
        beforeListing: (directory: string, witness: Version) =>
          isActive() &&
          witness === directoryVersion &&
          (directory === selected.parent || directories.has(directory))
            ? current(directory)
            : undefined,
        wasSearchable: (directory: string) => {
          const observed = isActive() ? versions.existing(directory) : undefined;
          return observed
            ? Effect.map(observed, (stamp) => stamp !== undefined)
            : Effect.succeed(false);
        },
        readDirectory: (directory: string) =>
          Effect.gen(function* () {
            const saved = directories.get(directory);
            const entries = saved?.entries;
            if (isActive() && saved && entries !== undefined) {
              delete saved.entries;
              if ((yield* current(directory)) === saved.stamp) return [...entries];
            }
            return yield* fileSystem.readDirectory(directory);
          }),
        confirmed: (root: string) =>
          Effect.gen(function* () {
            if (!isActive() || path.dirname(root) !== selected.parent) return false;
            const stamp = directories.get(root)?.stamp;
            if (stamp === undefined || (yield* current(selected.parent)) !== selected.stamp)
              return false;
            return (yield* current(root)) === stamp;
          }),
      };
    },
    retireInitial: () => {
      for (const [root, selected] of directories) {
        if (path.dirname(root) === rootNamespace?.parent) delete selected.entries;
        else directories.delete(root);
      }
    },
  };
};

/** The executor selects the physical source once when opening the phase. A publisher's
 * selected subtree and the workspace root can supply re-confirmable membership. */
export const workspaceDirectoryNames =
  (
    source: FileSystem.FileSystem,
    path: Path.Path,
    workspaceRoot: string,
    ordinary: DirectoryRead = source.readDirectory,
  ): DirectoryRead =>
  (target) =>
    Effect.gen(function* () {
      if (target !== workspaceRoot && !(yield* isSelectedPublishedInput(target, source)))
        return yield* ordinary(target);
      const listing = yield* captureNativeDirectoryNames(target).pipe(
        Effect.provideService(FileSystem.FileSystem, source),
        Effect.provideService(Path.Path, path),
      );
      return [...listing.names];
    });
