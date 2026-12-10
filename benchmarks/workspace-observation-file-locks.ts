import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";
import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

interface NativeEvent {
  readonly row: FirstWorkRow;
  readonly ordinal: number;
}

const witnessedFileGrant = (c: FirstWorkContext, target: string) => {
  if (
    !c.claimOperation ||
    !c.claimAcquired ||
    c.claimStage !== "admit" ||
    c.transaction === undefined ||
    c.fileClaimTarget !== target
  )
    return undefined;
  if (c.claimGrant) {
    const { entry, read, published } = c.claimGrant;
    return entry === target && read < published ? { read, held: published } : undefined;
  }
  return c.claimHold?.entry === target
    ? { read: c.claimHold.read, held: c.claimHold.read }
    : undefined;
};

/**
 * A native lease selects the physical write target. The subsequently locked
 * receipt reader still has to distinguish a new file, an absent file and a
 * symlink. A missing leaf also needs its parent resolved to distinguish
 * absence from a dangling ancestor. Count each native lookup once per hold.
 */
export const lockedReceiptLookups = (events: readonly NativeEvent[]) => {
  const grants = new Map<string, NativeEvent>();
  const leaves = new Map<string, NativeEvent>();
  const verified = new Map<number, string>();
  for (const event of events) {
    const { row, ordinal } = event;
    const c = row.context;
    const target = row.sources[0];
    if (row.kind !== "metadata" || row.sources.length !== 1 || !target || !c.fileLock || !c.holder)
      continue;
    if (
      c.claimRelation === "entry" &&
      row.operation === "lstat" &&
      target === "<workspace>/.axm/projection-containers.json" &&
      (c.nativeStatus === "success" || c.nativeStatus === "ENOENT")
    ) {
      const grant = witnessedFileGrant(c, target);
      if (grant && grant.held < ordinal) grants.set(c.fileLock, event);
      continue;
    }
    const admitted = grants.get(c.fileLock);
    if (!admitted || c.claimOperation || c.owner !== "axm.native.file-lock") continue;
    const entry = admitted.row.sources[0];
    const at = admitted.row.context;
    if (
      !entry ||
      !at.unit ||
      !at.closure ||
      c.unit !== at.unit ||
      c.closure !== at.closure ||
      c.port !== at.port ||
      c.port === undefined ||
      ordinal <= admitted.ordinal
    )
      continue;
    if (
      row.operation === "lstat" &&
      target === entry &&
      !leaves.has(c.fileLock) &&
      (c.nativeStatus === "success" || c.nativeStatus === "ENOENT")
    ) {
      leaves.set(c.fileLock, event);
      verified.set(ordinal, "observed-the-current-receipt-entry-after-its-exact-native-file-grant");
      continue;
    }
    const leaf = leaves.get(c.fileLock);
    if (
      leaf?.row.context.nativeStatus === "ENOENT" &&
      ordinal === leaf.ordinal + 1 &&
      row.operation === "promises.realpath" &&
      c.nativeStatus === "success" &&
      target === entry.slice(0, entry.lastIndexOf("/"))
    )
      verified.set(
        ordinal,
        "distinguished-an-absent-receipt-from-its-dangling-parent-under-the-grant",
      );
  }
  return verified;
};

/** Select the physical semaphore key, then check it against the native lease.
 * Match both observed operands and the actual receipt read or committed write
 * the file lock protected. Another grant, neighboring file or repeated lookup
 * cannot qualify a new nomination. */
export const fileLockRouteChecks = (
  events: readonly NativeEvent[],
  receiptLookups: ReadonlyMap<number, string>,
  reads: readonly NativePayloadWitness[],
  mutations: readonly {
    readonly fileWriteLock?: string | undefined;
    readonly operation: string;
    readonly targets: readonly string[];
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
  }[],
) => {
  const used = new Map<string, number>();
  const selections = new Map<string, NativeEvent>();
  const checked = new Map<number, string>();
  const useKey = (
    lock: string,
    target: string,
    unit: string | undefined,
    closure: string | undefined,
  ) => JSON.stringify([lock, target, unit, closure]);
  const recordUse = (key: string, mutationIndex: number) =>
    used.set(key, Math.max(used.get(key) ?? -1, mutationIndex));
  for (const [index, write] of mutations.entries()) {
    const target =
      write.operation === "writeFile" && write.targets.length === 1
        ? write.targets[0]
        : write.operation === "rename" && write.targets.length === 2
          ? write.targets[1]
          : undefined;
    if (target && write.fileWriteLock)
      recordUse(useKey(write.fileWriteLock, target, write.unit, write.closure), index);
  }
  for (const read of reads) {
    if (
      read.fileLock &&
      read.holder &&
      !read.unexplained &&
      read.outcome === "present" &&
      /^(?:promises\.)?readFile(?:Sync)?$/u.test(read.operation) &&
      read.sequence !== undefined
    ) {
      recordUse(useKey(read.fileLock, read.target, read.unit, read.closure), read.sequence);
    }
  }
  for (const { row, ordinal } of events) {
    const target = row.sources[0];
    const c = row.context;
    if (
      target &&
      c.fileLock &&
      row.operation === "lstat" &&
      receiptLookups.has(ordinal) &&
      c.mutationIndex !== undefined
    )
      recordUse(useKey(c.fileLock, target, c.unit, c.closure), c.mutationIndex);
  }
  const admitted = new Set<string>();
  const firstClaim = new Map<string, string>();
  for (const event of events) {
    const { row, ordinal } = event;
    const c = row.context;
    const source = row.sources[0],
      target = c.selectedFile ?? c.fileClaimTarget;
    if (
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      !c.fileLock ||
      !c.holder ||
      !target ||
      !source ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      c.mutationIndex === undefined
    )
      continue;
    const usedAt = used.get(useKey(c.fileLock, target, c.unit, c.closure));
    if (usedAt === undefined || c.mutationIndex > usedAt) continue;
    const key = JSON.stringify([
      c.fileLock,
      target,
      c.port,
      c.unit,
      c.closure,
      row.operation,
      source,
      row.input,
      row.options,
      row.result,
    ]);
    if (c.selectedFile && !c.claimOperation) {
      if (!selections.has(key)) selections.set(key, event);
      continue;
    }
    const select = selections.get(key),
      grant = witnessedFileGrant(c, target);
    if (
      !select ||
      !grant ||
      !c.claimRelation ||
      !(select.ordinal < grant.read && grant.held < ordinal)
    )
      continue;
    const nominated = firstClaim.get(c.fileLock);
    if (!c.claimOperation || (nominated && nominated !== c.claimOperation)) continue;
    firstClaim.set(c.fileLock, c.claimOperation);
    const ancestor =
      c.claimRelation === "marker" ? source.slice(0, source.lastIndexOf("/")) : source;
    if (
      c.claimRelation === "entry"
        ? source !== target
        : !target.startsWith(ancestor.endsWith("/") ? ancestor : ancestor + "/")
    )
      continue;
    // Duplicate selects and confirms remain uncredited.
    if (admitted.has(key)) continue;
    admitted.add(key);
    checked.set(
      select.ordinal,
      "selected-the-physical-file-lock-route-for-its-witnessed-native-use",
    );
    checked.set(ordinal, "confirmed-the-selected-file-lock-route-under-its-witnessed-lease");
  }
  return checked;
};
