import { isRelativeWithin } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  CurrentWorkspaceClosure,
  CurrentWorkspaceTransaction,
  protectSelectedWorkspaceEntry,
  resolveClaim,
  type WorkspaceTransactionContext,
} from "./context.js";
import { WorkspaceSnapshotError } from "./errors.js";
import { appendFootprint, recordCreatedDirectory } from "./footprint-recorder.js";
import { modifyTransactionLedger } from "./ledger-admission.js";
import type { DirectoryMove, Snapshot, TransactionLedger } from "./ledger.js";
import { equalPathStates, observePathState, replacePathState } from "./path-state.js";
import { createWorkspaceDirectories } from "./runtime-directories.js";

const refused = (target: string, cause: string) =>
  new WorkspaceSnapshotError({ target, step: "inspect-target", cause });

/** Both directions use the closure's admitted physical entries and the journal's
 * current subtree. A move transfers that subtree; unrelated entries keep their
 * own postimages. The rename is the last fallible step of this ledger transition. */
export const renameProtectedDirectory = Effect.fnUntraced(function* (
  transaction: WorkspaceTransactionContext,
  resolvedEntries: TransactionLedger["resolvedEntries"],
  snapshots: ReadonlyArray<Snapshot>,
  closure: string | undefined,
  source: string,
  destination: string,
  originalIdentity?: string,
) {
  const { fs, path } = transaction;
  const from = (yield* resolveClaim(transaction, source, "entry")).address;
  const to = (yield* resolveClaim(transaction, destination, "entry")).address;
  if (from.kind !== "directory" || resolvedEntries.get(from.lexicalPath) !== from.entryPath)
    return yield* refused(source, "directory-move-source-changed");
  if (to.kind !== "absent" || resolvedEntries.get(to.lexicalPath) !== to.entryPath)
    return yield* refused(destination, "directory-move-destination-occupied-or-changed");

  const tree = yield* observePathState(fs, path, from.entryPath);
  const identity = tree.get("");
  if (!identity?.startsWith("directory:") || (originalIdentity && identity !== originalIdentity))
    return yield* refused(source, "directory-move-identity-changed");

  let protectedSource = false;
  let protectedDestination = false;
  const updated: Array<Snapshot> = [];
  for (const snapshot of snapshots) {
    let expected = snapshot.expected;
    if (snapshot.closure === closure) {
      const before = path.relative(snapshot.target, from.entryPath);
      const after = path.relative(snapshot.target, to.entryPath);
      if (isRelativeWithin(path, before)) {
        const previous =
          before === ""
            ? expected
            : new Map(
                [...expected]
                  .filter(([key]) => key === before || key.startsWith(before + path.sep))
                  .map(([key, value]) => [path.relative(before, key), value]),
              );
        if (!equalPathStates(previous, tree))
          return yield* refused(source, "directory-move-preimage-changed");
        protectedSource = true;
        expected = replacePathState(path, expected, before, new Map([["", "absent"]]));
      }
      if (isRelativeWithin(path, after)) {
        if ((snapshot.expected.get(after) ?? "absent") !== "absent")
          return yield* refused(destination, "directory-move-destination-changed");
        protectedDestination = true;
        expected = replacePathState(path, expected, after, tree);
      }
    }
    updated.push(expected === snapshot.expected ? snapshot : { ...snapshot, expected });
  }
  if (!protectedSource || !protectedDestination)
    return yield* refused(source, "unprotected-directory-move");
  if (transaction.isTransitionCompromised())
    return yield* refused(source, "transition-compromised");
  yield* fs.rename(from.entryPath, to.entryPath);
  return { snapshots: updated, identity };
});

/** Preserve the package directory itself across both adoption and rollback. */
export const moveWorkspaceDirectory = Effect.fnUntraced(function* (
  source: string,
  destination: string,
) {
  const transaction = Option.getOrUndefined(yield* CurrentWorkspaceTransaction);
  if (!transaction) return yield* refused(source, "directory-move-needs-transaction");
  const closure = yield* CurrentWorkspaceClosure;
  yield* createWorkspaceDirectories({
    nativeRoot: transaction.nativeRoot,
    workspaceDir: transaction.workspaceDir,
    target: transaction.path.dirname(destination),
    prepare: protectSelectedWorkspaceEntry,
    record: recordCreatedDirectory,
  });
  yield* modifyTransactionLedger(transaction.ledger, (ledger) =>
    Effect.gen(function* () {
      const moved = yield* renameProtectedDirectory(
        transaction,
        ledger.resolvedEntries,
        ledger.snapshots,
        closure,
        source,
        destination,
      );
      const receipt: DirectoryMove = { closure, source, destination, identity: moved.identity };
      return [
        undefined,
        {
          ...ledger,
          snapshots: moved.snapshots,
          directoryMoves: [...ledger.directoryMoves, receipt],
        },
      ] as const;
    }),
  );
  yield* appendFootprint({ path: source, change: "removed" });
  yield* appendFootprint({ path: destination, change: "created" });
}, Effect.uninterruptible);
