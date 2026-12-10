/** Container receipts use the workspace's existing native lock, journal and atomic writer. */
import { writeFileAtomic } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  NativeEntryRemoval,
  matchesRecordedDirectory,
  type ObservedNativeEntry,
  type ContainerReceiptMutation,
} from "../locations/index.js";
import { protectSelectedWorkspaceEntry } from "./context.js";
import type { WorkspaceFileWriteLocksService } from "./file-write-locks.js";
import { recordCreatedDirectory, recordFilePublication } from "./footprint-recorder.js";
import { retireWorkspacePath } from "./retirement.js";
import { createdWorkspaceDirectories } from "./scope.js";

export const makeReceiptStoreMutation = <E>(args: {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly removal: NativeEntryRemoval["Service"];
  readonly locks: WorkspaceFileWriteLocksService;
  readonly authorize: (
    target: string,
  ) => Effect.Effect<ObservedNativeEntry, unknown, FileSystem.FileSystem | Path.Path>;
  readonly mapFailure: (target: string, cause: unknown) => E;
}): ContainerReceiptMutation<E, never> => {
  const { fs, path } = args;
  const settle = <A>(
    target: string,
    body: Effect.Effect<A, unknown, FileSystem.FileSystem | Path.Path | NativeEntryRemoval>,
  ) =>
    body.pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
      Effect.provideService(NativeEntryRemoval, args.removal),
      Effect.mapError((cause) => args.mapFailure(target, cause)),
    );
  return {
    inheritedDirectories: createdWorkspaceDirectories,
    recordCreatedDirectory: (identity) =>
      settle(identity.physicalPath, recordCreatedDirectory(identity)),
    withLock: (target, effect) =>
      args.locks
        .withLock(target, effect)
        .pipe(
          Effect.catchTag("WorkspaceSnapshotError", (cause) =>
            Effect.fail(args.mapFailure(target, cause)),
          ),
        ),
    createDirectory: (target) =>
      settle(
        target,
        Effect.gen(function* () {
          const { address } = yield* args.authorize(target);
          yield* protectSelectedWorkspaceEntry(target, { fs, path, address });
          return yield* fs.makeDirectory(target).pipe(
            Effect.as(true),
            Effect.catch((cause) =>
              cause.reason._tag === "AlreadyExists" ? Effect.succeed(false) : Effect.fail(cause),
            ),
          );
        }),
      ),
    write: (target, contents, prior) =>
      settle(
        target,
        Effect.gen(function* () {
          const { address } = yield* args.authorize(target);
          // Even a matching locked read can be deleted or replaced before protection.
          const heldEqual = Option.contains(prior.text, contents);
          const existed = heldEqual ? yield* fs.exists(target) : Option.isSome(prior.text);
          // The store owner has already created and identified each missing ancestor.
          // If a different writer removes the parent, the atomic write must fail.
          yield* protectSelectedWorkspaceEntry(target, { fs, path, address });
          yield* writeFileAtomic(fs, {
            targetPath: target,
            content: contents,
            ...(heldEqual ? { skipIfUnchanged: "ignore-read-errors" as const } : {}),
            onPublished: (publication) =>
              recordFilePublication(
                { path: target, change: existed ? "modified" : "created" },
                publication,
              ),
            mapError: (cause) => cause,
          });
        }),
      ),
    retire: (target, expected) =>
      settle(
        target,
        Effect.gen(function* () {
          const selected = yield* args.authorize(target);
          const matches =
            expected === "file"
              ? selected.address.kind === "file"
              : matchesRecordedDirectory(expected, selected.address, selected.referent);
          if (!matches) return yield* Effect.fail("receipt-entry-changed-before-retirement");
          yield* retireWorkspacePath(selected, {
            emptyOnly: expected !== "file",
            selected: { fs, path, address: selected.address },
          });
        }),
      ),
  };
};
