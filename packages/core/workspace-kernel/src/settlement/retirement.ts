import { isNotFound } from "@agentxm/host-primitives";
import { getDefaultHighWaterMark } from "node:stream";
import { NativeEntryRemoval } from "../locations/index.js";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { modifyTransactionLedger } from "./ledger-admission.js";
import type { SelectedWorkspaceEntry } from "./scope.js";

import {
  assertNativeMutationWithinRoots,
  sameObservedNativeEntry,
  resolveObservedNativeEntry,
  type ObservedNativeEntry,
  resolveNativeReferent,
  type NativeEntryAddress,
} from "../locations/index.js";
import {
  CurrentWorkspaceClosure,
  CurrentWorkspaceTransaction,
  protectTransition,
  resolveClaim,
  selectedWorkspaceEntryPath,
  type ProtectObservation,
} from "./context.js";
import {
  WorkspaceRestorationError,
  WorkspaceSnapshotError,
  type WorkspaceRecoveryEntry,
} from "./errors.js";
import { recordFootprint } from "./footprint-recorder.js";
import type { Snapshot, TransactionLedger } from "./ledger.js";
import {
  equalPathStates,
  observePathState,
  observePathStateExcept,
  type ObserveFileDigest,
} from "./path-state.js";

/** Whether an observed root value is an entry of the fresh address kind. */
const sameEntryKind = (root: string | undefined, kind: NativeEntryAddress["kind"]): boolean => {
  switch (kind) {
    case "symlink":
      return root?.startsWith("link:") === true;
    case "file":
      return root?.startsWith("file:") === true;
    case "directory":
      return root?.startsWith("directory:") === true;
    default:
      return false;
  }
};

/** The retirement's outcome and the ledger it commits: the protected one unless it retired. */
const settle = (
  exit: Exit.Exit<TransactionLedger, WorkspaceSnapshotError>,
  protectedLedger: TransactionLedger,
): readonly [Exit.Exit<void, WorkspaceSnapshotError>, TransactionLedger] =>
  Exit.isSuccess(exit) ? [Exit.void, exit.value] : [Exit.failCause(exit.cause), protectedLedger];

/** One transaction retains up to one native stream buffer of bytes for exact
 * comparison across independent reads of its retired files. */
export const makeRetirementFileDigests = (): ObserveFileDigest => {
  const retained = new Map<string, { readonly bytes: Uint8Array; readonly digest: string }>();
  let remaining = getDefaultHighWaterMark(false);
  return (file, bytes, compute) =>
    Effect.gen(function* () {
      const previous = retained.get(file);
      if (previous !== undefined) {
        return Buffer.compare(previous.bytes, bytes) === 0 ? previous.digest : yield* compute;
      }
      const digest = yield* compute;
      const weight = bytes.byteLength + Buffer.byteLength(file);
      if (weight <= remaining) {
        retained.set(file, { bytes: Uint8Array.from(bytes), digest });
        remaining -= weight;
      }
      return digest;
    });
};

/** Select an optional removal once. A transaction authorizes this proposal and
 * independently verifies the same physical entry after taking its lease. Return
 * its spelling so the owner can settle receipts even when the entry was absent. */
export const retireWorkspacePathIfPresent = Effect.fnUntraced(function* (target: string) {
  const current = Option.getOrUndefined(yield* CurrentWorkspaceTransaction);
  const fs = yield* FileSystem.FileSystem,
    path = yield* Path.Path;
  if (current?.fs === fs && current.path === path) {
    const entry = yield* resolveClaim(current, target, "entry");
    if (entry.address.kind !== "absent")
      yield* retireWorkspacePath(entry, {
        emptyOnly: false,
        selected: { fs, path, address: entry.address },
      });
    return entry.address.entryPath;
  }
  const { address } = yield* resolveObservedNativeEntry(target);
  if (address.kind !== "absent") yield* retireWorkspacePath(target);
  return address.entryPath;
});

/**
 * Removal capability for an owner that has just verified its unit's ownership.
 * The existing transaction keeps the original entry, including filesystem
 * identity, until commit. No authority is inferred from reaching this function.
 */
export const retireWorkspacePath = Effect.fn("axm.publish.retire-native")(function* (
  entry: string | Pick<ObservedNativeEntry, "address">,
  options?: {
    readonly emptyOnly: boolean;
    /** A scope-authorized physical claim proposal. The journal still admits the entry after acquiring it. */
    readonly selected?: SelectedWorkspaceEntry;
  },
): Effect.fn.Return<
  void,
  WorkspaceSnapshotError,
  FileSystem.FileSystem | Path.Path | NativeEntryRemoval
> {
  const target = typeof entry === "string" ? entry : entry.address.lexicalPath;
  const preview = typeof entry === "string" ? undefined : entry;
  const fs = yield* FileSystem.FileSystem;
  const removal = yield* NativeEntryRemoval;
  const path = yield* Path.Path;
  const current = yield* CurrentWorkspaceTransaction;
  const closure = yield* CurrentWorkspaceClosure;
  if (preview && Option.isSome(current) && (current.value.fs !== fs || current.value.path !== path))
    return yield* new WorkspaceSnapshotError({
      target,
      step: "inspect-target",
      cause: "selected-entry-port-changed",
    });
  if (Option.isNone(current)) {
    const failure = (cause: unknown) => new WorkspaceSnapshotError({ target, step: "copy", cause });
    if (
      preview &&
      !sameObservedNativeEntry(
        preview,
        yield* resolveObservedNativeEntry(target).pipe(Effect.mapError(failure)),
      )
    )
      return yield* new WorkspaceSnapshotError({
        target,
        step: "inspect-target",
        cause: "selected-entry-replaced",
      });
    if (options?.emptyOnly === true)
      yield* removal.removeEmptyDirectory(target).pipe(Effect.mapError(failure));
    else if (preview) {
      if (preview.address.kind !== "file" && preview.address.kind !== "symlink")
        return yield* new WorkspaceSnapshotError({
          target,
          step: "inspect-target",
          cause: "full-selected-tree-requires-a-transaction",
        });
      yield* removal.unlink(target).pipe(Effect.mapError(failure));
    } else
      yield* fs.remove(target, { recursive: true, force: false }).pipe(Effect.mapError(failure));
    yield* recordFootprint({ path: target, change: "removed" });
    return;
  }
  const context = current.value;
  const digest = context.fs === fs ? context.retirementDigests : undefined;
  const retire = (ledger: TransactionLedger, observed: Option.Option<ProtectObservation>) =>
    Effect.gen(function* () {
      const selected = yield* assertNativeMutationWithinRoots(
        context.nativeRoots,
        target,
        "entry",
        path.dirname(context.workspaceDir),
        context.nativeRootWitnesses,
      ).pipe(Effect.withSpan("axm.publish.select-retirement-route"));
      const address = selected.address;
      const owner = ledger.snapshots.find(
        (snapshot) =>
          snapshot.closure === closure &&
          (address.entryPath === snapshot.target ||
            address.entryPath.startsWith(`${snapshot.target}${path.sep}`)),
      );
      if (owner === undefined)
        return yield* new WorkspaceSnapshotError({
          target,
          step: "inspect-target",
          cause: "unprotected-retirement",
        });
      // This admission's protection observed the owner tree. While the fresh
      // address still names it with the same kind, that observation stands
      // in for another; the check before the rename stays fresh.
      const reused = Option.filter(
        observed,
        (observation) =>
          observation.target === owner.target &&
          owner.target === address.entryPath &&
          sameEntryKind(observation.state.get(""), address.kind),
      );
      const actual = Option.isSome(reused)
        ? reused.value.state
        : yield* observePathState(fs, path, owner.target);
      if (!equalPathStates(actual, owner.expected))
        return yield* new WorkspaceSnapshotError({
          target,
          step: "inspect-target",
          cause: "foreign-change",
        });
      if (address.kind === "absent") return ledger;
      // A refusal decided on a reused observation is preceded by a fresh one,
      // so a foreign change since protection still takes precedence.
      const refuse =
        (store?: string) =>
        <A, E, R>(
          effect: Effect.Effect<A, E, R>,
        ): Effect.Effect<A, E | WorkspaceSnapshotError, R> =>
          Option.isNone(reused)
            ? effect
            : effect.pipe(
                Effect.catch((failure) =>
                  Effect.gen(function* () {
                    if (
                      equalPathStates(
                        yield* observePathState(fs, path, owner.target),
                        owner.expected,
                      )
                    )
                      return yield* Effect.fail(failure);
                    if (store !== undefined)
                      yield* removal.removeEmptyDirectory(store).pipe(Effect.ignore);
                    return yield* new WorkspaceSnapshotError({
                      target,
                      step: "inspect-target",
                      cause: "foreign-change",
                    });
                  }),
                ),
              );
      const { original, anchor } = yield* Effect.gen(function* () {
        const original = Option.isSome(reused)
          ? new Map(actual)
          : yield* observePathState(fs, path, address.entryPath, undefined, digest);
        if (options?.emptyOnly === true && (address.kind !== "directory" || original.size !== 1))
          return yield* new WorkspaceSnapshotError({
            target,
            step: "inspect-target",
            cause: "directory-not-empty",
          });
        // Keep the quarantine outside the retired subtree on its own device.
        // Walking toward the authorized native root stops at a mount boundary.
        // This admission's route assertion resolved an ordinary selected root
        // live; other spellings resolve fresh.
        const nativeRoot = selected.root.ordinary
          ? selected.root.physicalRoot
          : yield* resolveNativeReferent(selected.nativeRoot);
        const workspaceRoot =
          selected.root.ordinary && context.nativeRoot === selected.nativeRoot
            ? nativeRoot
            : yield* resolveNativeReferent(context.nativeRoot);
        const separateRoot = nativeRoot !== workspaceRoot;
        if (address.entryPath === nativeRoot && (!separateRoot || options?.emptyOnly !== true))
          return yield* new WorkspaceSnapshotError({
            target,
            step: "inspect-target",
            cause: "cannot-retire-authority-root",
          });
        let anchor = separateRoot ? path.dirname(nativeRoot) : path.dirname(address.entryPath);
        const device = (yield* fs.stat(anchor)).dev;
        while (!separateRoot && anchor !== nativeRoot) {
          const parent = path.dirname(anchor);
          if (parent === anchor || (yield* fs.stat(parent)).dev !== device) break;
          anchor = parent;
        }
        if (anchor === owner.target || anchor.startsWith(`${owner.target}${path.sep}`)) {
          return yield* new WorkspaceSnapshotError({
            target,
            step: "inspect-target",
            cause: "retirement-needs-separate-boundary",
          });
        }
        return { original, anchor };
      }).pipe(refuse());
      const store = yield* fs
        .makeTempDirectory({ directory: anchor, prefix: ".axm-retired-" })
        .pipe(refuse());
      const backup = path.join(store, "entry");
      const storeIdentity = yield* Effect.gen(function* () {
        const storeIdentity = (yield* observePathState(fs, path, store)).get("");
        if (storeIdentity === undefined || !storeIdentity.startsWith("directory:"))
          return yield* new WorkspaceSnapshotError({
            target: store,
            step: "create-store",
            cause: "retirement-store-unreadable",
          });
        return storeIdentity;
      }).pipe(refuse(store));
      yield* Effect.gen(function* () {
        const fresh = yield* assertNativeMutationWithinRoots(
          context.nativeRoots,
          target,
          "entry",
          path.dirname(context.workspaceDir),
          context.nativeRootWitnesses,
        ).pipe(Effect.withSpan("axm.publish.admit-quarantine-rename"));
        if (
          (preview !== undefined && !sameObservedNativeEntry(preview, fresh)) ||
          fresh.address.entryPath !== address.entryPath ||
          !equalPathStates(
            yield* observePathState(fs, path, address.entryPath, undefined, digest).pipe(
              Effect.withSpan("axm.publish.verify-before-quarantine"),
            ),
            original,
          )
        )
          return yield* new WorkspaceSnapshotError({
            target,
            step: "inspect-target",
            cause: "foreign-change",
          });
        yield* fs.rename(address.entryPath, backup);
      }).pipe(Effect.onError(() => removal.removeEmptyDirectory(store).pipe(Effect.ignore)));
      return {
        ...ledger,
        snapshots: ledger.snapshots.map((snapshot) =>
          snapshot === owner
            ? {
                ...snapshot,
                retirements: [
                  ...(snapshot.retirements ?? []),
                  {
                    target: address.entryPath,
                    backup,
                    original,
                    storeIdentity,
                    ...(digest === undefined ? {} : { digests: { fs, read: digest } }),
                  },
                ],
              }
            : snapshot,
        ),
      };
    }).pipe(
      Effect.mapError((cause) =>
        cause instanceof WorkspaceSnapshotError
          ? cause
          : new WorkspaceSnapshotError({ target, step: "copy", cause }),
      ),
    );
  // Protection and retirement are one admission. A failed retirement still
  // commits the protection, whose snapshot and store remain the transaction's.
  const retired = yield* modifyTransactionLedger(context.ledger, (ledger) =>
    Effect.gen(function* () {
      const protection = yield* protectTransition(context, ledger, target, closure, {
        digest,
        expectedEntry: preview,
        proposedEntry: selectedWorkspaceEntryPath(context, target, options?.selected),
      }).pipe(Effect.withSpan("axm.publish.snapshot"));
      return settle(
        yield* retire(protection.ledger, protection.observed).pipe(Effect.exit),
        protection.ledger,
      );
    }),
  );
  yield* retired;
  yield* recordFootprint({ path: target, change: "removed" });
}, Effect.uninterruptible);

/** Rename preserves each relative spelling. Reopen every member, and use its
 * original SHA only if the actual bytes still match on the admitting port. */
export const observeRetiredEntry = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  entry: NonNullable<Snapshot["retirements"]>[number],
) => {
  const digests = entry.digests;
  const read: ObserveFileDigest | undefined =
    digests?.fs === fs
      ? (file, bytes, compute) =>
          digests.read(path.join(entry.target, path.relative(entry.backup, file)), bytes, compute)
      : undefined;
  return observePathState(fs, path, entry.backup, undefined, read);
};

/** Cleanup is part of settlement; a modified retained original is preserved. */
export const cleanupRetirements = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  snapshots: ReadonlyArray<Snapshot>,
): Effect.Effect<void, WorkspaceRestorationError> =>
  Effect.forEach(
    snapshots.flatMap((snapshot) => snapshot.retirements ?? []),
    (entry) =>
      Effect.gen(function* () {
        const store = path.dirname(entry.backup);
        // A matching store's entry is observed fresh, in full, just below.
        const storeState = yield* observePathStateExcept(
          fs,
          path,
          store,
          path.basename(entry.backup),
          entry.storeIdentity,
        );
        if (
          storeState.get("") !== entry.storeIdentity ||
          [...storeState.keys()].some(
            (name) => name !== "" && name !== "entry" && !name.startsWith(`entry${path.sep}`),
          )
        ) {
          return yield* new WorkspaceRestorationError({
            target: store,
            step: "foreign-change",
            cause: undefined,
            retained: [store],
          });
        }
        const state = yield* observeRetiredEntry(fs, path, entry);
        if (state.get("") !== "absent" && !equalPathStates(state, entry.original)) {
          return yield* new WorkspaceRestorationError({
            target: entry.backup,
            step: "foreign-change",
            cause: undefined,
            retained: [entry.backup],
          });
        }
        yield* fs.remove(store, { recursive: true, force: true }).pipe(
          Effect.mapError(
            (cause) =>
              new WorkspaceRestorationError({
                target: entry.backup,
                step: "stage",
                cause,
                retained: [entry.backup],
              }),
          ),
        );
      }),
    { discard: true },
  );

/** Report only preimages that remain present after attempted restoration. */
export const recoveryEntries = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  snapshots: ReadonlyArray<Snapshot>,
): Effect.fn.Return<ReadonlyArray<WorkspaceRecoveryEntry>> {
  const entries: Array<WorkspaceRecoveryEntry> = [];
  for (const snapshot of snapshots) {
    if (snapshot.state === "copied")
      entries.push({
        originalPath: snapshot.target,
        recoveryPath: snapshot.backup,
        kind: "snapshot",
      });
    for (const original of snapshot.retirements ?? []) {
      if (
        yield* fs.lstat(original.backup).pipe(
          Effect.as(true),
          Effect.catch((cause) => Effect.succeed(!isNotFound(cause))),
        )
      ) {
        entries.push({
          originalPath: original.target,
          recoveryPath: original.backup,
          kind: "retired-entry",
        });
      }
    }
  }
  return entries;
});
