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
  type NativeAuthorityRootWitness,
  type ContainerReceiptMutation,
} from "../locations/index.js";
import { protectSelectedWorkspaceEntry, protectWithWorkspaceRoots } from "./context.js";
import type { WorkspaceFileWriteLocksService } from "./file-write-locks.js";
import { recordCreatedDirectory, recordFilePublication } from "./footprint-recorder.js";
import { retireWorkspacePath } from "./retirement.js";
import { createdWorkspaceDirectories, selectedWorkspaceNativeRoots } from "./scope.js";

/**
 * Build receipt mutations under the caller's workspace locks and write authority. Map lock,
 * admission and filesystem failures through `mapFailure`.
 */
export const makeReceiptStoreMutation = <E, AuthorizationError, WitnessError = never>(args: {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly removal: NativeEntryRemoval["Service"];
  readonly locks: WorkspaceFileWriteLocksService;
  readonly authorize: (
    target: string,
  ) => Effect.Effect<ObservedNativeEntry, AuthorizationError, FileSystem.FileSystem | Path.Path>;
  /** Original native roots used by this authorizer, when the transaction can own the same selection. */
  readonly workspaceRoots?: {
    readonly ownerRoot: string;
    readonly roots: ReadonlyArray<string>;
    readonly witnesses?: Effect.Effect<
      ReadonlyArray<NativeAuthorityRootWitness> | undefined,
      WitnessError,
      FileSystem.FileSystem | Path.Path
    >;
  };
  readonly mapFailure: (target: string, cause: unknown) => E;
}): ContainerReceiptMutation<E, never> => {
  const { fs, path } = args;
  const settle = <A, Failure>(
    target: string,
    body: Effect.Effect<A, Failure, FileSystem.FileSystem | Path.Path | NativeEntryRemoval>,
  ) =>
    body.pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
      Effect.provideService(NativeEntryRemoval, args.removal),
      Effect.mapError((cause) => args.mapFailure(target, cause)),
    );
  const protectInOwner = (target: string) =>
    Effect.gen(function* () {
      const roots = args.workspaceRoots;
      if (!roots) return false;
      const selected = yield* (
        roots.witnesses ?? selectedWorkspaceNativeRoots(path.dirname(target), roots.roots, fs, path)
      );
      return (
        selected !== undefined &&
        (yield* protectWithWorkspaceRoots(target, fs, path, roots.ownerRoot, selected))
      );
    });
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
          const heldEqual = Option.contains(prior.text, contents);
          // A potentially unchanged publication observes existence between selection and protection.
          const protectedByOwner = !heldEqual && (yield* protectInOwner(target));
          const selected = protectedByOwner ? undefined : yield* args.authorize(target);
          const existed = heldEqual ? yield* fs.exists(target) : Option.isSome(prior.text);
          // The store owner has already created and identified each missing ancestor.
          // If a different writer removes the parent, the atomic write must fail.
          if (selected)
            yield* protectSelectedWorkspaceEntry(target, { fs, path, address: selected.address });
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
