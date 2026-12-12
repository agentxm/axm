/**
 * The ambient transaction context and the write registration primitives
 * every workspace writer calls.
 *
 * `protectWorkspacePath` and `protectCreatedAncestors` snapshot a path before
 * its first mutation within the active closure. The context itself — the
 * ledger reference and the two ambient references that carry it — is
 * package-private: the transaction runner in `./transaction.ts` constructs
 * and provides it, and nothing outside this package can reach the ledger.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as SynchronizedRef from "effect/SynchronizedRef";
import { modifyTransactionLedger } from "./ledger-admission.js";

import {
  admittedFileContent,
  nativeEntryIdentity,
  type AdmittedFileContent,
  type ContainerIdentity,
  type ObservedNativeEntry,
  type NativeLocationError,
  resolveObservedNativeEntry,
  sameObservedNativeEntry,
  assertNativeMutationWithinRoots,
  resolveNativeReferent,
  type NativeAuthorityRootWitness,
} from "../locations/index.js";
import type { SelectedWorkspaceEntry } from "./scope.js";
import type { BoundaryClaims } from "./boundary-claims.js";
import { WorkspaceSnapshotError } from "./errors.js";
import { isProtected, withSnapshot, type Snapshot, type TransactionLedger } from "./ledger.js";
import {
  equalPathStates,
  observeNativeRoute,
  observePathState,
  observePathEntry,
  observePublishedFile,
  observeRollbackPreimage,
  replacePathState,
  type PathState,
  type ObservedRegularFile,
} from "./path-state.js";
import { isNotFound, isRelativeWithin, type FilePublication } from "@agentxm/host-primitives";

export interface WorkspaceTransactionContext {
  readonly claims: BoundaryClaims;
  readonly isTransitionCompromised: () => boolean;
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly workspaceDir: string;
  readonly documentPaths: ReadonlyArray<string>;
  /** A settled document copy is available only while both physical versions still match. */
  readonly documentBackups: WeakMap<
    AdmittedFileContent,
    { readonly file: string; readonly current: Effect.Effect<boolean> }
  >;
  readonly nativeRoot: string;
  readonly nativeRoots: ReadonlyArray<string>;
  readonly nativeRootWitnesses: ReadonlyArray<NativeAuthorityRootWitness>;
  /** The one serialized record of preimages, closures, and pending restorations. */
  readonly ledger: SynchronizedRef.SynchronizedRef<TransactionLedger>;
}

/** The active transaction, when one is running on this fiber's context. */
export const CurrentWorkspaceTransaction = ServiceMap.Reference<
  Option.Option<WorkspaceTransactionContext>
>("@agentxm/workspace-kernel/settlement/CurrentWorkspaceTransaction", {
  defaultValue: () => Option.none(),
});

/**
 * The semantic closure whose mutations are currently executing. Snapshots
 * taken while a closure is active belong to it: they are dropped when the
 * closure settles and restored when it — and only it — rolls back. Snapshots
 * taken outside any closure belong to the operation closure and are restored
 * by the transaction's own failure handling.
 */
export const CurrentWorkspaceClosure = ServiceMap.Reference<string | undefined>(
  "@agentxm/workspace-kernel/settlement/CurrentWorkspaceClosure",
  { defaultValue: () => undefined },
);

export const resolveClaim = (
  context: WorkspaceTransactionContext,
  target: string,
  mutation: "entry" | "content",
) =>
  assertNativeMutationWithinRoots(
    context.nativeRoots,
    target,
    mutation,
    context.path.dirname(context.workspaceDir),
    context.nativeRootWitnesses,
  ).pipe(
    Effect.provideService(FileSystem.FileSystem, context.fs),
    Effect.provideService(Path.Path, context.path),
    Effect.mapError(
      (cause) => new WorkspaceSnapshotError({ target, step: "inspect-target", cause }),
    ),
  );

/** Select the physical address to claim, then authorize it at the end of the shared admission. */
const claimNativeMutation = Effect.fn("axm.native.claim")(function* (
  context: WorkspaceTransactionContext,
  target: string,
  mutation: "entry" | "content",
  priorBoundary?: string,
  destination?: string,
) {
  const relative = context.path.relative(context.nativeRoot, target);
  if (isRelativeWithin(context.path, relative))
    yield* Effect.annotateCurrentSpan("axm.native.workspace-entry", relative);
  const resolve = resolveClaim(context, target, mutation);
  const boundaryOf = ({ address }: Effect.Success<typeof resolve>) =>
    mutation === "entry" ? address.entryPath : (address.referentPath ?? address.entryPath);
  const boundary =
    priorBoundary ?? boundaryOf(yield* resolve.pipe(Effect.withSpan("axm.native.select-claim")));
  yield* context.claims
    .claim(destination === undefined ? [boundary] : [boundary, destination])
    .pipe(Effect.withSpan("axm.native.acquire-claim"));
  const admitted = yield* resolve.pipe(Effect.withSpan("axm.native.admit-claim"));
  if (boundaryOf(admitted) !== boundary)
    return yield* new WorkspaceSnapshotError({
      target,
      step: "inspect-target",
      cause: "native-alias-changed",
    });
  return admitted;
});

/** Nominate the semaphore key now and reauthorize it after waiting. A compatible
 * workspace claim can use this same bounded selection to acquire its native lease. */
export const selectWorkspaceFileLock = Effect.fnUntraced(function* (
  target: string,
  fs: FileSystem.FileSystem,
  path: Path.Path,
) {
  const transaction = Option.getOrUndefined(yield* CurrentWorkspaceTransaction);
  if (transaction && transaction.fs === fs && transaction.path === path) {
    const relative = path.relative(transaction.nativeRoot, target);
    const selected = yield* resolveClaim(transaction, target, "content").pipe(
      Effect.withSpan("axm.native.select-file-lock", {
        attributes: isRelativeWithin(path, relative)
          ? { "axm.native.workspace-entry": relative }
          : {},
      }),
    );
    const physical = selected.address.referentPath ?? selected.address.entryPath;
    return {
      physical,
      confirm: claimNativeMutation(transaction, target, "content", physical),
    };
  }
  const resolve = resolveNativeReferent(target).pipe(
    Effect.provideService(FileSystem.FileSystem, fs),
    Effect.provideService(Path.Path, path),
    Effect.mapError(
      (cause) => new WorkspaceSnapshotError({ target, step: "inspect-target", cause }),
    ),
  );
  const physical = yield* resolve;
  const confirm = Effect.gen(function* () {
    if (transaction) yield* claimNativeMutation(transaction, target, "content");
    if ((yield* resolve) !== physical)
      return yield* new WorkspaceSnapshotError({
        target,
        step: "inspect-target",
        cause: "native-alias-changed",
      });
  });
  return { physical, confirm: confirm.pipe(Effect.as(undefined)) };
});

/**
 * Take one target's preimage into the ledger, deduplicating on first touch
 * per closure. One serialized ledger transition: the snapshot store is
 * created, the backup name allocated, and the bytes copied while the ledger
 * is held, so no concurrent registration or rollback observes a half-taken
 * snapshot.
 */
export const protectInContext = (
  context: WorkspaceTransactionContext,
  target: string,
  closure: string | undefined,
): Effect.Effect<void, WorkspaceSnapshotError> =>
  protectAndObserve(context, target, closure).pipe(Effect.asVoid);

interface ProtectionOptions {
  readonly proposedEntry?: string | undefined;
  readonly expectedEntry?: Pick<ObservedNativeEntry, "address"> | undefined;
  readonly destination?: string;
}

const protectAndObserve = (
  context: WorkspaceTransactionContext,
  target: string,
  closure: string | undefined,
  options?: ProtectionOptions,
) =>
  modifyTransactionLedger(context.ledger, (ledger) =>
    protectTransition(context, ledger, target, closure, options).pipe(
      Effect.map(({ observed, ledger: next }) => [observed, next] as const),
    ),
  ).pipe(Effect.withSpan("axm.publish.snapshot"));

/** The whole-tree observation of a protected target taken in one protection. */
export interface ProtectObservation {
  readonly target: string;
  /** Not retained by the ledger: the caller may keep it. */
  readonly state: PathState;
}

/**
 * The ledger transition of `protectInContext`, for a caller that continues
 * the same admission. `observed` is the target's observation when this
 * transition took one in full (a first protection, or the re-check of an
 * exact snapshot); any later use stays within the admission.
 */
export const protectTransition = (
  context: WorkspaceTransactionContext,
  ledger: TransactionLedger,
  target: string,
  closure: string | undefined,
  options?: ProtectionOptions,
): Effect.Effect<
  { readonly ledger: TransactionLedger; readonly observed: Option.Option<ProtectObservation> },
  WorkspaceSnapshotError
> =>
  Effect.gen(function* () {
    const { fs, path } = context;
    const relative = path.relative(context.nativeRoot, target);
    const attributes = isRelativeWithin(path, relative)
      ? { "axm.native.workspace-entry": relative }
      : {};
    yield* Effect.annotateCurrentSpan(attributes);
    // The ledger names the boundary to claim. The claim still reauthorizes
    // its current route and the workspace markers before using the ledger.
    const lexical = path.resolve(target);
    const grant = yield* currentFileGrant;
    const lockedEntry =
      grant?.open && grant.owner === context && grant.lexical === lexical
        ? grant.physicalEntry
        : undefined;
    // Reserve the destination with the stage. Only its later protection can
    // authorize the live route under that claim and take its rollback preimage.
    const resolvedEntries = new Map(ledger.resolvedEntries);
    let destination: string | undefined;
    if (options?.destination !== undefined) {
      const key = path.resolve(options.destination);
      destination =
        resolvedEntries.get(key) ??
        (yield* resolveClaim(context, key, "entry").pipe(
          Effect.withSpan("axm.native.select-claim"),
        )).address.entryPath;
      resolvedEntries.set(key, destination);
    }
    const afterAdmission = yield* claimNativeMutation(
      context,
      target,
      "entry",
      ledger.resolvedEntries.get(lexical) ?? lockedEntry ?? options?.proposedEntry,
      destination,
    );
    const { address, nativeRoot } = afterAdmission;
    if (options?.expectedEntry && !sameObservedNativeEntry(options.expectedEntry, afterAdmission))
      return yield* new WorkspaceSnapshotError({
        target,
        step: "inspect-target",
        cause: "selected-entry-replaced",
      });
    const normalized = address.entryPath;
    if (address.kind === "file" && BigInt(address.links ?? "1") > 1n) {
      return yield* new WorkspaceSnapshotError({
        target,
        step: "inspect-target",
        cause: "hardlinked-native-file",
      });
    }
    const observedLedger = {
      ...ledger,
      resolvedEntries: resolvedEntries.set(address.lexicalPath, normalized),
    };
    // First-touch dedupe is per closure: a later closure touching a target
    // an earlier closure already committed needs its own — post-commit —
    // preimage, so restoring it undoes only that closure's work.
    const exact = ledger.snapshots.find(
      (snapshot) => snapshot.closure === closure && snapshot.target === normalized,
    );
    const selectedDocument = context.documentPaths.includes(address.lexicalPath);
    const readPreimage = observeRollbackPreimage(fs, path, normalized, selectedDocument);
    let rechecked: Option.Option<ProtectObservation> = Option.none();
    if (exact !== undefined) {
      const { state } = yield* readPreimage.pipe(
        Effect.withSpan("axm.publish.recheck-existing-claim", { attributes }),
      );
      if (!equalPathStates(state, exact.expected)) {
        return yield* new WorkspaceSnapshotError({
          target,
          step: "inspect-target",
          cause: "foreign-change",
        });
      }
      rechecked = Option.some({ target: normalized, state });
    }
    if (
      isProtected(ledger, closure, normalized) ||
      ledger.snapshots.some(
        (snapshot) =>
          snapshot.closure === closure && normalized.startsWith(`${snapshot.target}${path.sep}`),
      )
    ) {
      yield* Effect.annotateCurrentSpan("axm.cache.outcome", "hit");
      return { ledger: observedLedger, observed: rechecked };
    }
    yield* Effect.annotateCurrentSpan("axm.cache.outcome", "miss");
    const initial = yield* readPreimage.pipe(
      Effect.withSpan("axm.publish.capture-rollback-preimage", { attributes }),
    );
    const expected = initial.state;
    // The snapshot retains `expected`; the caller receives its own copy.
    const observed = Option.some({ target: normalized, state: new Map(expected) });
    if ([...expected.values()].includes("unreadable")) {
      return yield* new WorkspaceSnapshotError({
        target,
        step: "inspect-target",
        cause: "unreadable-preimage",
      });
    }
    const route = yield* Effect.gen(function* () {
      const parents = yield* observeNativeRoute(fs, path, normalized, nativeRoot).pipe(
        Effect.withSpan("axm.publish.capture-ancestor-route", {
          attributes,
        }),
      );
      // The admission's own route assertion has just resolved an ordinary
      // root live: its referent is the root itself and it is not a link.
      if (afterAdmission.root.ordinary)
        return {
          parents,
          nativeRoot,
          physicalRoot: afterAdmission.root.physicalRoot,
          rootLink: undefined,
        };
      const physicalRoot = yield* resolveNativeReferent(nativeRoot);
      const rootLink = Option.getOrUndefined(yield* fs.readLink(nativeRoot).pipe(Effect.option));
      return { parents, nativeRoot, physicalRoot, rootLink };
    }).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
      Effect.mapError(
        (cause) => new WorkspaceSnapshotError({ target, step: "inspect-target", cause }),
      ),
    );
    if ([...route.parents.values()].includes("unreadable"))
      return yield* new WorkspaceSnapshotError({
        target,
        step: "inspect-target",
        cause: "unreadable-parent-route",
      });
    // Recheck the entry after walking its ancestor route. A replacement
    // must not turn the earlier observation into a different rollback action.
    const entry = yield* fs.lstat(normalized).pipe(
      Effect.withSpan("axm.publish.verify-preimage-entry", { attributes }),
      Effect.map(Option.some),
      Effect.catchIf(isNotFound, () => Effect.succeedNone),
      Effect.mapError(
        (cause) => new WorkspaceSnapshotError({ target, step: "inspect-target", cause }),
      ),
    );
    const root = expected.get("");
    const changed = () =>
      new WorkspaceSnapshotError({ target, step: "inspect-target", cause: "foreign-change" });
    if (Option.isSome(entry) && entry.value.type === "SymbolicLink") {
      const link = yield* fs
        .readLink(normalized)
        .pipe(
          Effect.mapError(
            (cause) => new WorkspaceSnapshotError({ target, step: "inspect-target", cause }),
          ),
        );
      if (root !== `link:${link}`) return yield* changed();
      const snapshot: Snapshot = {
        closure,
        route,
        expected,
        preimage: expected,
        target: normalized,
        state: "symlink",
        linkTarget: link,
      };
      return { ledger: withSnapshot(observedLedger, snapshot, observedLedger), observed };
    }
    if ((root === "absent") !== Option.isNone(entry) || root?.startsWith("link:"))
      return yield* changed();
    if (Option.isNone(entry)) {
      // Initial admission can protect a missing leaf before publication
      // protects its missing parent. They restore as one absent boundary.
      const descendants = ledger.snapshots.filter(
        (snapshot) =>
          snapshot.closure === closure && snapshot.target.startsWith(`${normalized}${path.sep}`),
      );
      for (const previous of descendants) {
        const actual = yield* observePathState(fs, path, previous.target);
        if (previous.state !== "absent" || !equalPathStates(actual, previous.expected)) {
          return yield* new WorkspaceSnapshotError({
            target: previous.target,
            step: "inspect-target",
            cause: "foreign-change",
          });
        }
      }
      return {
        ledger: withSnapshot(
          {
            ...observedLedger,
            snapshots: ledger.snapshots.filter((snapshot) => !descendants.includes(snapshot)),
          },
          {
            closure,
            route,
            expected,
            preimage: expected,
            target: normalized,
            state: "absent",
            retirements: descendants.flatMap((snapshot) => snapshot.retirements ?? []),
          },
          observedLedger,
        ),
        observed,
      };
    }
    const identity = nativeEntryIdentity(entry.value);
    if (
      Option.isNone(identity) ||
      (entry.value.type === "Directory"
        ? root !== `directory:${identity.value}`
        : !root?.startsWith(`file:${identity.value}:`))
    )
      return yield* changed();
    const snapshotDir =
      ledger.snapshotDir ??
      (yield* fs
        .makeTempDirectory({ prefix: "axm-rollback-" })
        .pipe(
          Effect.mapError(
            (cause) =>
              new WorkspaceSnapshotError({ target: normalized, step: "create-store", cause }),
          ),
        ));
    const admitted = initial.admittedFile;
    const backup = yield* Effect.gen(function* () {
      const previous =
        selectedDocument && admitted !== undefined
          ? context.documentBackups.get(admitted)
          : undefined;
      // Live closures and incomplete recoveries still own their backups.
      if (
        previous !== undefined &&
        admitted?.current !== undefined &&
        ledger.pendingRestorations.length === 0 &&
        !ledger.snapshots.some(
          (snapshot) => snapshot.state === "copied" && snapshot.backup === previous.file,
        ) &&
        (yield* previous.current)
      ) {
        if (!(yield* admitted.current)) return yield* changed();
        return previous.file;
      }

      const destination = path.join(snapshotDir, `${ledger.snapshotSequence}.snap`);
      const copy = fs
        .copy(normalized, destination, { preserveTimestamps: true })
        .pipe(
          Effect.mapError(
            (cause) => new WorkspaceSnapshotError({ target: normalized, step: "copy", cause }),
          ),
        );
      if (
        admitted?.current === undefined ||
        entry.value.type !== "File" ||
        Option.isNone(initial.bytes)
      )
        return yield* copy.pipe(Effect.as(destination));

      const contents = initial.bytes.value;
      const current = admitted.current;
      const preserve = Effect.gen(function* () {
        yield* copy;
        if (!(yield* current.pipe(Effect.withSpan("axm.publish.confirm-rollback-copy"))))
          return yield* changed();
        if (!selectedDocument) return;
        const stored = yield* admittedFileContent(fs, destination, "once").pipe(
          Effect.mapError(
            (cause) => new WorkspaceSnapshotError({ target: normalized, step: "copy", cause }),
          ),
        );
        if (Option.isNone(stored)) return;
        if (
          stored.value.current === undefined ||
          Buffer.compare(stored.value.copyBytes(), contents) !== 0
        )
          return yield* changed();
        context.documentBackups.set(admitted, { file: destination, current: stored.value.current });
      });
      return yield* preserve.pipe(
        Effect.as(destination),
        Effect.onError(() =>
          (ledger.snapshotDir === undefined
            ? fs.remove(snapshotDir, { recursive: true, force: true })
            : fs.remove(destination, { force: true })
          ).pipe(Effect.ignore),
        ),
      );
    });
    // If a broader directory is protected after one of its children, its
    // live tree already includes that earlier AXM write. Rewind those child
    // preimages in the backup before coalescing them into one boundary.
    const descendants = ledger.snapshots.filter(
      (snapshot) =>
        snapshot.closure === closure && snapshot.target.startsWith(`${normalized}${path.sep}`),
    );
    let preimage = expected;
    for (const previous of descendants) {
      const actual = yield* observePathState(fs, path, previous.target);
      if (!equalPathStates(actual, previous.expected)) {
        return yield* new WorkspaceSnapshotError({
          target: previous.target,
          step: "inspect-target",
          cause: "foreign-change",
        });
      }
      const nestedBackup = path.join(backup, path.relative(normalized, previous.target));
      preimage = replacePathState(
        path,
        preimage,
        path.relative(normalized, previous.target),
        previous.preimage,
      );
      yield* Effect.gen(function* () {
        yield* fs.remove(nestedBackup, { recursive: true, force: true });
        if (previous.state === "absent") return;
        yield* fs.makeDirectory(path.dirname(nestedBackup), { recursive: true });
        if (previous.state === "symlink") yield* fs.symlink(previous.linkTarget, nestedBackup);
        else yield* fs.copy(previous.backup, nestedBackup, { preserveTimestamps: true });
      }).pipe(
        Effect.mapError(
          (cause) => new WorkspaceSnapshotError({ target: normalized, step: "copy", cause }),
        ),
      );
    }
    return {
      ledger: withSnapshot(
        {
          ...observedLedger,
          snapshots: ledger.snapshots.filter((snapshot) => !descendants.includes(snapshot)),
        },
        {
          closure,
          route,
          expected,
          preimage,
          target: normalized,
          state: "copied",
          ...(admitted?.current !== undefined ? { versionedFile: true } : {}),
          backup,
          retirements: descendants.flatMap((snapshot) => snapshot.retirements ?? []),
        },
        { snapshotDir, snapshotSequence: ledger.snapshotSequence + 1 },
      ),
      observed,
    };
  });

/** State of the native entry and its match against an explicitly observed publication. */
interface Readback {
  readonly state: PathState;
  readonly matchesPublication?: boolean;
}

/** Capture a completed AXM mutation, independently of whether output recording is enabled. */
const recordPostimage = <Entry extends { readonly address: { readonly entryPath: string } }, E>(
  target: string,
  select: (
    target: string,
  ) => Effect.Effect<Entry, NativeLocationError, FileSystem.FileSystem | Path.Path>,
  observe: (
    fs: FileSystem.FileSystem,
    path: Path.Path,
    target: string,
    entry: Entry,
  ) => Effect.Effect<Readback>,
  validate: (actual: Readback | undefined) => Effect.Effect<void, E>,
): Effect.Effect<Option.Option<PathState>, E> =>
  Effect.gen(function* () {
    const current = yield* CurrentWorkspaceTransaction;
    if (Option.isNone(current)) return Option.none();
    const context = current.value;
    const closure = yield* CurrentWorkspaceClosure;
    const { fs, path } = context;
    return yield* modifyTransactionLedger(context.ledger, (ledger) =>
      Effect.gen(function* () {
        const physical = yield* select(target).pipe(
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, path),
          Effect.option,
        );
        if (Option.isNone(physical)) {
          yield* validate(undefined);
          return [Option.none<PathState>(), ledger] as const;
        }
        const entry = physical.value.address.entryPath;
        // Only a successful verification may update the journal.
        const actual = yield* observe(fs, path, entry, physical.value).pipe(
          Effect.tap(validate),
          Effect.map(({ state }) => state),
        );
        const snapshots: Array<Snapshot> = [];
        for (const snapshot of ledger.snapshots) {
          const relative = path.relative(snapshot.target, entry);
          if (snapshot.closure === closure && isRelativeWithin(path, relative)) {
            const expected = new Map(replacePathState(path, snapshot.expected, relative, actual));
            // Recursive creation adds ancestor entries too. Observe only each
            // directory entry, never absorb unrecorded siblings into AXM's delta.
            if (relative !== "" && actual.get("") !== "absent") {
              let parent = path.dirname(entry);
              while (
                parent === snapshot.target ||
                parent.startsWith(`${snapshot.target}${path.sep}`)
              ) {
                const key = path.relative(snapshot.target, parent);
                if (expected.get(key) === undefined || expected.get(key) === "absent") {
                  expected.set(key, yield* observePathEntry(fs, path, parent));
                }
                if (parent === snapshot.target) break;
                parent = path.dirname(parent);
              }
            }
            snapshots.push({ ...snapshot, expected });
          } else snapshots.push(snapshot);
        }
        return [Option.some(actual), { ...ledger, snapshots }] as const;
      }),
    );
  });

/** Journal the physical entry itself. Resolve its parent once; the readback
 * independently inspects the current leaf, including a dangling or redirected link. */
const selectPublishedEntry = (target: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const lexical = path.resolve(target);
    const parent = yield* resolveNativeReferent(path.dirname(lexical));
    return { address: { entryPath: path.join(parent, path.basename(lexical)) } };
  });

/** Legacy directory/removal changes have no staged file identity. */
export const observeWorkspacePostimage = (target: string, regularFile?: ObservedRegularFile) =>
  recordPostimage(
    target,
    selectPublishedEntry,
    (fs, path, entry) =>
      observePathState(
        fs,
        path,
        entry,
        regularFile === undefined
          ? undefined
          : (absolute, bytes, digest) =>
              regularFile(path.relative(entry, absolute).split(path.sep).join("/"), bytes, digest),
      ).pipe(Effect.map((state) => ({ state }))),
    () => Effect.void,
  );

export const recordWorkspacePostimage = (target: string) =>
  observeWorkspacePostimage(target).pipe(
    Effect.withSpan("axm.publish.record-native-postimage"),
    Effect.asVoid,
  );

/** An exclusive mkdir only creates an empty directory. The journal can record that
 * inode; foreign children or a replacement must never enter the rollback postimage. */
export const recordWorkspaceDirectoryCreation = (identity: ContainerIdentity) =>
  recordPostimage(
    identity.physicalPath,
    resolveObservedNativeEntry,
    (fs, _path, entry, physical) =>
      Effect.gen(function* () {
        const expected = identity.entry;
        const current = Option.getOrUndefined(physical.referent);
        const matches =
          entry === identity.physicalPath &&
          physical.address.kind === "directory" &&
          current?.device === expected.device &&
          current.inode === expected.inode &&
          current.birthtime === expected.birthtime &&
          current.mode === expected.mode;
        const empty =
          matches &&
          (yield* fs.readDirectory(entry).pipe(
            Effect.map((names) => names.length === 0),
            Effect.catch(() => Effect.succeed(false)),
          ));
        const stamp = `directory:${expected.device}:${expected.inode}:${expected.birthtime}:${expected.mode}`;
        return { state: new Map([["", stamp]]), matchesPublication: empty };
      }),
    (actual) =>
      actual?.matchesPublication
        ? Effect.void
        : Effect.fail(
            new WorkspaceSnapshotError({
              target: identity.physicalPath,
              step: "verify-publication",
              cause: "created-directory-changed-before-recording",
            }),
          ),
  ).pipe(Effect.asVoid, Effect.withSpan("axm.publish.record-created-directory"));

/** Verify the complete published file before it can become rollback authority. */
export const recordWorkspaceFilePostimage = (target: string, publication: FilePublication) =>
  recordPostimage(
    target,
    selectPublishedEntry,
    (fs, path, entry) => observePublishedFile(fs, path, entry, publication),
    (actual) =>
      Effect.gen(function* () {
        if (!actual?.matchesPublication)
          return yield* new WorkspaceSnapshotError({
            target,
            step: "verify-publication",
            cause:
              actual === undefined
                ? "publication-route-unresolvable"
                : "publication-changed-before-recording",
          });
      }).pipe(Effect.withSpan("axm.verify.publication", { attributes: { "axm.work.count": 1 } })),
  ).pipe(Effect.asVoid);

/** The fresh native preimage when the current closure actually observed this exact target. */
export const protectWorkspacePathObserving = Effect.fnUntraced(function* (
  target: string,
  options?: ProtectionOptions,
) {
  const current = yield* CurrentWorkspaceTransaction;
  if (Option.isNone(current)) return Option.none<ProtectObservation>();
  return yield* protectAndObserve(current.value, target, yield* CurrentWorkspaceClosure, options);
});

/** A proposal supplies the claim key only for the same host and lexical target. */
export const selectedWorkspaceEntryPath = (
  context: WorkspaceTransactionContext,
  target: string,
  selected?: SelectedWorkspaceEntry,
): string | undefined =>
  selected !== undefined &&
  selected.fs === context.fs &&
  selected.path === context.path &&
  selected.address.lexicalPath === context.path.resolve(target)
    ? selected.address.entryPath
    : undefined;

/** The transaction reopens the route under its claim and compares any supplied
 * preimage. A false result leaves that check with the direct writer. */
export const protectSelectedWorkspaceEntry = Effect.fnUntraced(function* (
  target: string,
  selected: SelectedWorkspaceEntry | undefined,
  expectedEntry?: Pick<ObservedNativeEntry, "address">,
) {
  const current = yield* CurrentWorkspaceTransaction;
  if (Option.isNone(current)) return false;
  const context = current.value;
  const proposed = selectedWorkspaceEntryPath(context, target, selected);
  if (selected && expectedEntry && proposed === undefined)
    return yield* new WorkspaceSnapshotError({
      target,
      step: "inspect-target",
      cause: "selected-entry-port-changed",
    });
  yield* protectAndObserve(context, target, yield* CurrentWorkspaceClosure, {
    proposedEntry: proposed,
    expectedEntry,
  });
  return true;
});

const currentFileGrant = ServiceMap.Reference<
  | {
      readonly owner: WorkspaceTransactionContext;
      open: boolean;
      readonly lexical: string;
      readonly physicalEntry: string;
    }
  | undefined
>("@agentxm/workspace-kernel/settlement/CurrentFileGrant", { defaultValue: () => undefined });

/** The native file lock can nominate its already selected entry for the journal.
 * Its scope ends with the lock; the journal still obtains and checks its own entry claim. */
export const underWorkspaceFileGrant = <A, E, R>(
  admitted: ObservedNativeEntry | undefined,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const owner = Option.getOrUndefined(yield* CurrentWorkspaceTransaction);
    if (!admitted || !owner) return yield* body;
    const grant = {
      owner,
      open: true,
      lexical: admitted.address.lexicalPath,
      physicalEntry: admitted.address.entryPath,
    };
    return yield* body.pipe(
      Effect.provideService(currentFileGrant, grant),
      Effect.ensuring(
        Effect.sync(() => {
          grant.open = false;
        }),
      ),
    );
  });

/** A native writer whose ports, owner and original root witnesses belong to this
 * transaction can ask the journal to select and protect the entry itself. */
export const protectWithWorkspaceRoots = (
  target: string,
  fs: FileSystem.FileSystem,
  path: Path.Path,
  ownerRoot: string,
  roots: ReadonlyArray<NativeAuthorityRootWitness>,
) =>
  Effect.gen(function* () {
    const active = Option.getOrUndefined(yield* CurrentWorkspaceTransaction);
    if (
      !active ||
      fs !== active.fs ||
      path !== active.path ||
      ownerRoot !== path.dirname(active.workspaceDir) ||
      roots !== active.nativeRootWitnesses
    )
      return false;
    yield* protectInContext(active, target, yield* CurrentWorkspaceClosure);
    return true;
  });

/** Snapshot a path before its first mutation when a workspace transaction is active. */
export const protectWorkspacePath = (
  target: string | { readonly stagingPath: string; readonly destination: string },
) =>
  (typeof target === "string"
    ? protectWorkspacePathObserving(target)
    : protectWorkspacePathObserving(target.stagingPath, { destination: target.destination })
  ).pipe(Effect.asVoid);

/**
 * Protect the first ancestor a recursive directory creation is about to
 * create, so restoration removes the created directory chain instead of
 * leaving empty parents behind. No-op outside a transaction or when the
 * directory already exists.
 */
export const protectCreatedAncestors = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  directory: string,
): Effect.Effect<void, WorkspaceSnapshotError> =>
  CurrentWorkspaceTransaction.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.void,
        onSome: (context) =>
          Effect.gen(function* () {
            let firstMissing: string | undefined;
            let current = path.resolve(directory);
            while (true) {
              const exists = yield* fs.exists(current).pipe(
                Effect.mapError(
                  (cause) =>
                    new WorkspaceSnapshotError({
                      target: current,
                      step: "inspect-ancestor",
                      cause,
                    }),
                ),
              );
              if (exists) break;
              firstMissing = current;
              const parent = path.dirname(current);
              if (parent === current) break;
              current = parent;
            }
            if (firstMissing !== undefined) {
              const closure = yield* CurrentWorkspaceClosure;
              yield* protectInContext(context, firstMissing, closure);
            }
          }),
      }),
    ),
  );
