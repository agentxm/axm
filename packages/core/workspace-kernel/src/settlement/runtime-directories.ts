import { isRelativeWithin } from "@agentxm/host-primitives";
import { NativeEntryRemoval } from "../locations/index.js";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Result from "effect/Result";

import {
  admitDirectoryCreation,
  assertNativeMutationWithin,
  captureContainerIdentity,
  sameContainerIdentity,
  verifyContainerIdentity,
  type ContainerIdentity,
} from "../locations/index.js";
import { WorkspaceDirectoryError } from "./errors.js";

import type { SelectedWorkspaceEntry } from "./scope.js";

interface WorkspaceDirectoryCreation<PrepareError, RecordError> {
  readonly nativeRoot: string;
  readonly workspaceDir: string;
  readonly target: string;
  /** Runtime ancestors can precede the workspace owner's creation. */
  readonly identityOwnerRoot?: string;
  readonly mode?: number;
  readonly prepare?: (
    target: string,
    selected: SelectedWorkspaceEntry,
  ) => Effect.Effect<void, PrepareError>;
  /** Receipts owned by a scope that also cleans up partial creation and contention retries. */
  readonly created?: Map<string, ContainerIdentity>;
  /** A journal may perform I/O after mkdir. Its caller must independently confirm the result. */
  readonly record?: (identity: ContainerIdentity) => Effect.Effect<void, RecordError>;
}

/** Select the absent parents once. A publication that will record ownership needs the
 * workspace-bound anchor before the first mkdir. Each exclusive mkdir still obtains its own claim. */
export const prepareWorkspaceDirectories = Effect.fnUntraced(
  function* <PrepareError = never, RecordError = never>(
    args: WorkspaceDirectoryCreation<PrepareError, RecordError>,
    captureOwnerAnchor: boolean,
  ) {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const missing: string[] = [];
    const receipts = args.created ?? new Map<string, ContainerIdentity>();
    let lastCreated: ContainerIdentity | undefined;
    let ancestor = args.target;
    while (!(yield* fs.exists(ancestor))) {
      missing.push(ancestor);
      const parent = path.dirname(ancestor);
      if (parent === ancestor)
        return yield* new WorkspaceDirectoryError({
          path: args.target,
          step: "create",
          cause: "runtime-parent-absent",
        });
      ancestor = parent;
    }
    const ownerRoot = path.dirname(args.workspaceDir);
    const rooted = {
      nativeRoot: args.nativeRoot,
      ownerRoot,
      identityOwnerRoot: args.identityOwnerRoot ?? ownerRoot,
      target: args.target,
    };
    if (missing.length === 0) {
      // Nothing is created, so a self-rooted anchor and its re-verification
      // bracket no mutation. A rooted capture of a directory observes everything
      // they would; any other outcome takes the full sequence for its result.
      const existing = yield* captureContainerIdentity(rooted).pipe(Effect.result);
      if (Result.isSuccess(existing) && (existing.success.entry.mode & 0o170000) === 0o040000)
        return {
          createdDirectories: [...receipts.values()],
          ownerAnchor: undefined,
          missingDirectories: missing,
        };
    }
    const proof = { nativeRoot: ancestor, ownerRoot: ancestor, target: ancestor };
    const ownerAnchor =
      captureOwnerAnchor && missing.length > 0
        ? yield* captureContainerIdentity({ ...proof, ownerRoot })
        : undefined;
    const anchor =
      ownerAnchor?.ownerRoot === ancestor ? ownerAnchor : yield* captureContainerIdentity(proof);
    for (const directory of [...missing].reverse()) {
      const relative = path.relative(ownerRoot, directory);
      const attributes = isRelativeWithin(path, relative)
        ? { "axm.native.workspace-entry": relative }
        : {};
      const recorded = yield* Effect.gen(function* () {
        return yield* Effect.uninterruptible(
          Effect.gen(function* () {
            if (args.prepare) {
              const address = yield* assertNativeMutationWithin(
                args.nativeRoot,
                directory,
                "entry",
                ownerRoot,
              );
              yield* args.prepare(directory, { fs, path, address });
            }
            const admitted = yield* admitDirectoryCreation(
              directory,
              args.nativeRoot,
              ownerRoot,
              lastCreated ?? anchor,
            ).pipe(Effect.withSpan("axm.publish.admit-native-directory", { attributes }));
            if (!admitted)
              return yield* new WorkspaceDirectoryError({
                path: directory,
                step: "create",
                cause: "runtime-parent-changed",
              });
            const created = yield* fs.makeDirectory(directory, { mode: args.mode }).pipe(
              Effect.as(true),
              Effect.catch((cause) =>
                cause.reason._tag === "AlreadyExists" ? Effect.succeed(false) : Effect.fail(cause),
              ),
            );
            if (!created) return undefined;
            const identity = yield* captureContainerIdentity({ ...rooted, target: directory }).pipe(
              Effect.withSpan("axm.publish.identify-created-directory", { attributes }),
            );
            receipts.set(identity.physicalPath, identity);
            if (args.record) yield* args.record(identity);
            return identity;
          }),
        );
      }).pipe(Effect.withSpan("axm.publish.create-native-directory", { attributes }));
      if (recorded) lastCreated = recorded;
    }
    // The final fresh capture already checked every ordinary directory between its
    // root and target. An ancestor outside that chain, or an aliased anchor, still
    // needs its own live proof.
    const finalEntry = path.relative(ownerRoot, args.target);
    const createdTarget = lastCreated?.target === args.target ? lastCreated : undefined;
    const current =
      createdTarget && !args.record
        ? Result.succeed(createdTarget)
        : yield* captureContainerIdentity(rooted).pipe(
            Effect.withSpan("axm.publish.verify-directory-tree", {
              attributes: isRelativeWithin(path, finalEntry)
                ? { "axm.native.workspace-entry": finalEntry }
                : {},
            }),
            Effect.result,
          );
    const held =
      Result.isSuccess(current) &&
      anchor.target === anchor.physicalPath &&
      current.success.target === current.success.physicalPath &&
      (current.success.target === anchor.target ||
        current.success.target.startsWith(anchor.target + path.sep))
        ? [current.success.root, ...current.success.parents].find(
            (item) => item.path === anchor.physicalPath,
          )
        : undefined;
    const unchanged =
      held === undefined
        ? yield* verifyContainerIdentity(anchor, proof)
        : held.identity.device === anchor.entry.device &&
          held.identity.inode === anchor.entry.inode &&
          held.identity.mode === anchor.entry.mode &&
          held.identity.birthtime === anchor.entry.birthtime;
    if (
      !unchanged ||
      (createdTarget &&
        Result.isSuccess(current) &&
        createdTarget !== current.success &&
        !sameContainerIdentity(current.success, createdTarget))
    )
      return yield* new WorkspaceDirectoryError({
        path: args.target,
        step: "create",
        cause: "runtime-parent-changed",
      });
    if (Result.isFailure(current)) return yield* current.failure;
    return { createdDirectories: [...receipts.values()], ownerAnchor, missingDirectories: missing };
  },
  (effect, args) =>
    effect.pipe(
      Effect.mapError((cause) =>
        cause instanceof WorkspaceDirectoryError
          ? cause
          : new WorkspaceDirectoryError({ path: args.target, step: "create", cause }),
      ),
    ),
);

/** Only successful exclusive mkdir calls establish creation authority. */
export const createWorkspaceDirectories = <PrepareError = never, RecordError = never>(
  args: WorkspaceDirectoryCreation<PrepareError, RecordError>,
) => Effect.map(prepareWorkspaceDirectories(args, false), (result) => result.createdDirectories);

/** rmdir refuses foreign additions atomically, including additions after the identity check. */
export const removeEmptyRuntimeDirectories = (identities: ReadonlyArray<ContainerIdentity>) =>
  Effect.forEach(
    [...identities].sort((left, right) => right.physicalPath.length - left.physicalPath.length),
    (identity) =>
      Effect.gen(function* () {
        if (
          !(yield* verifyContainerIdentity(identity, {
            nativeRoot: identity.nativeRoot,
            ownerRoot: identity.ownerRoot,
            identityOwnerRoot: identity.identityOwnerRoot,
            target: identity.target,
          }))
        )
          return;
        yield* (yield* NativeEntryRemoval).removeEmptyDirectory(identity.physicalPath);
      }).pipe(Effect.ignore),
    { discard: true },
  );
