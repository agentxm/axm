import { claimedLookup } from "./workspace-observation-claim-grants.js";
import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";
import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";
import { nativeRetirements } from "./workspace-observation-retirements.js";

interface NativeEvent {
  readonly row: FirstWorkRow;
  readonly ordinal: number;
}

/** The no-follow lookup, file stamp and readability decision must address the
 * same physical operand, port and write position. */
export function* readableFileVersions(events: readonly NativeEvent[]) {
  for (const [index, leaf] of events.entries()) {
    if (leaf.row.operation !== "lstat") continue;
    const stat = events[index + 1],
      access = events[index + 2];
    if (stat?.row.operation !== "promises.stat" || access?.row.operation !== "promises.access")
      continue;
    const c = stat.row.context,
      entry = leaf.row.input,
      at = c.mutationIndex;
    if (
      c.port === undefined ||
      !c.unit ||
      !c.closure ||
      at === undefined ||
      !c.versionProbe ||
      access.row.context.versionProbe !== c.versionProbe ||
      ![leaf, stat, access].every(
        ({ row }) =>
          row.kind === "metadata" &&
          row.input === entry &&
          row.sources.length === 1 &&
          row.sources[0] === entry &&
          row.context.holder &&
          row.context.nativeStatus === "success" &&
          row.context.port === c.port &&
          row.context.unit === c.unit &&
          row.context.closure === c.closure &&
          row.context.mutationIndex === at &&
          row.context.fileLock === c.fileLock,
      )
    )
      continue;
    yield { leaf, entry, at, pair: [stat, access] as const };
  }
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

interface FilePublication {
  readonly operation: string;
  readonly targets: readonly string[];
  readonly fileWriteLock?: string | undefined;
  readonly retirement?: string | undefined;
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
}

/** At this cursor the next write either changes the held file itself or stages
 * the exact bytes renamed into it. Intervening writes do not prove this use. */
const publishesFile = (writes: readonly FilePublication[], c: FirstWorkContext, entry: string) => {
  if (c.mutationIndex === undefined) return false;
  const next = writes[c.mutationIndex];
  if (
    next?.operation !== "writeFile" ||
    next.targets.length !== 1 ||
    next.unit !== c.unit ||
    next.closure !== c.closure
  )
    return false;
  const stage = next.targets[0];
  if (stage === entry) return next.fileWriteLock === c.fileLock;
  const rename = writes[c.mutationIndex + 1];
  return (
    stage?.startsWith(entry + ".tmp.") &&
    rename?.operation === "rename" &&
    rename.targets.length === 2 &&
    rename.targets[0] === stage &&
    rename.targets[1] === entry &&
    rename.fileWriteLock === c.fileLock &&
    rename.unit === c.unit &&
    rename.closure === c.closure
  );
};

/** A file grant admits a physical route for the private journal. After the
 * journal reaches disk the writer still must detect a redirected parent, a new
 * workspace marker or a formerly absent leaf before using that route. Match a
 * specific grant, preimage, native lookup and completed write in that order. */
export const journaledPublicationRoutes = (
  events: readonly NativeEvent[],
  writes: readonly FilePublication[],
  lockedLookups: ReadonlyMap<number, string> = new Map(),
  payloads: readonly NativePayloadWitness[] = [],
) => {
  const retirements = nativeRetirements(writes);
  const journals = new Map<
    string,
    { kind: "file" | "missing"; captured: number; verified?: number; sealed?: number }
  >();
  const firstSeal = new Map<string, number>();
  const acquisitions = new Map<
    string,
    { entry: string; read: number; admitted: number; transaction: number }
  >();
  const subject = (c: FirstWorkContext, entry: string) =>
    JSON.stringify([c.unit, c.closure, c.port, entry]);
  const identity = (c: FirstWorkContext) =>
    JSON.stringify([
      c.snapshot,
      c.snapshotClaim,
      c.snapshotEntry,
      c.fileLock,
      c.port,
      c.unit,
      c.closure,
      c.mutationIndex,
    ]);
  for (const { ordinal, row } of events) {
    const c = row.context,
      entry = c.snapshotEntry ?? c.fileClaimTarget;
    if (
      !entry ||
      !c.holder ||
      !c.fileLock ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      c.mutationIndex === undefined ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      row.sources[0] !== entry
    )
      continue;
    const key = identity(c);
    const kind = c.entryKind;
    const grant = witnessedFileGrant(c, entry);
    if (
      grant &&
      c.transaction !== undefined &&
      (!c.snapshot || c.snapshotClaim === c.claimOperation) &&
      row.operation === "lstat" &&
      c.claimRelation === "entry" &&
      grant.held < ordinal &&
      (!c.snapshot || kind === "file"
        ? c.nativeStatus === "success"
        : kind === "missing" && c.nativeStatus === "ENOENT")
    )
      acquisitions.set(key, {
        entry,
        read: grant.read,
        admitted: ordinal,
        transaction: c.transaction,
      });
    if (!c.snapshot || !c.snapshotClaim) continue;
    if (
      row.operation === "lstat" &&
      (kind === "file" || kind === "missing") &&
      kind === c.capturedKind &&
      c.nativeStatus === (kind === "file" ? "success" : "ENOENT")
    ) {
      if (c.snapshotStage === "capture" && !journals.has(key))
        journals.set(key, { kind, captured: ordinal });
      const journal = journals.get(key);
      if (
        c.snapshotStage === "verify" &&
        c.observedAncestor &&
        journal?.kind === kind &&
        journal.captured < ordinal &&
        journal.verified === undefined
      ) {
        journal.verified = ordinal;
        if (kind === "missing") journal.sealed = ordinal;
      }
    } else {
      const journal = journals.get(key);
      if (
        journal?.kind === "file" &&
        journal.verified !== undefined &&
        journal.sealed === undefined &&
        c.snapshotStage === "copied" &&
        c.savedFileAt !== undefined &&
        journal.verified < c.savedFileAt &&
        c.savedFileAt < ordinal &&
        c.savedEntry === entry &&
        c.copiedEntry === entry &&
        c.nativeStatus === "success" &&
        row.operation === "promises.stat"
      )
        journal.sealed = ordinal;
    }
    const journal = journals.get(key),
      acquisition = acquisitions.get(key);
    if (
      journal?.sealed === ordinal &&
      acquisition &&
      acquisition.admitted < journal.captured &&
      publishesFile(writes, c, entry)
    ) {
      const name = JSON.stringify([subject(c, entry), acquisition.transaction]);
      if (!firstSeal.has(name)) firstSeal.set(name, ordinal);
    }
  }
  // A locked patch selection and a journal action can each confirm the same
  // bytes. Require both native halves, their intervening exact file grant,
  // and the publication or retirement these decisions permitted.
  const versionChecks = new Map<number, { previous: FirstWorkRow; cause: string }>();
  const selections = new Map<string, readonly [NativeEvent, NativeEvent]>();
  for (const { leaf, pair, entry } of readableFileVersions(events)) {
    const { row, ordinal } = leaf,
      c = row.context;
    if (
      !c.fileLock ||
      !pair.every(
        ({ row: part }) =>
          part.count === 1 &&
          part.context.contentGuard === "before" &&
          part.context.version !== undefined &&
          (part.context.byteReads ?? 0) > 0 &&
          part.context.versionSourcePort === c.port &&
          part.context.snapshotStage === c.snapshotStage &&
          identity(part.context) === identity(c),
      )
    )
      continue;
    const name = subject(c, entry);
    const held = JSON.stringify([name, c.fileLock, c.mutationIndex]);
    if (lockedLookups.has(ordinal) && !c.snapshot) {
      selections.set(held, pair);
      continue;
    }
    const prior = selections.get(held),
      selectionGrant = prior && acquisitions.get(identity(prior[0].row.context)),
      acquisition = acquisitions.get(identity(c));
    if (
      !prior ||
      !acquisition ||
      !selectionGrant ||
      selectionGrant.entry !== entry ||
      selectionGrant.admitted >= prior[0].ordinal ||
      selectionGrant.transaction !== acquisition.transaction ||
      !c.snapshot ||
      !c.snapshotClaim ||
      c.snapshotEntry !== entry ||
      c.entryKind !== "file" ||
      prior[1].ordinal >= acquisition.read ||
      acquisition.admitted >= ordinal
    )
      continue;
    const journal = journals.get(identity(c)),
      previousSeal = firstSeal.get(JSON.stringify([name, acquisition.transaction]));
    const captured =
      c.snapshotStage === "capture" &&
      journal?.captured === ordinal &&
      journal.sealed !== undefined &&
      journal.sealed > pair[1].ordinal;
    const rechecked =
      c.snapshotStage === "recheck" &&
      previousSeal !== undefined &&
      previousSeal < prior[0].ordinal;
    if (!captured && !rechecked) continue;
    let cause = "confirmed-the-locked-patch-input-at-its-journal-claim-before-publication";
    if (!publishesFile(writes, c, entry)) {
      const retirement = c.retirement && retirements.get(c.retirement);
      if (
        !rechecked ||
        !retirement ||
        retirement.source !== entry ||
        retirement.unit !== c.unit ||
        retirement.closure !== c.closure ||
        retirement.allocation !== c.mutationIndex ||
        retirement.rename !== retirement.allocation + 1 ||
        !pair.every(({ row: part }) => part.context.retirement === c.retirement) ||
        !payloads.some(
          (read) =>
            read.retirement === c.retirement &&
            read.sequence === retirement.rename &&
            read.fileLock === c.fileLock &&
            read.unit === c.unit &&
            read.closure === c.closure &&
            read.holder &&
            !read.unexplained &&
            read.target === entry &&
            read.outcome === "present" &&
            /^(?:promises\.)?readFile(?:Sync)?$/u.test(read.operation),
        )
      )
        continue;
      cause = "confirmed-the-locked-patch-input-at-its-journal-claim-before-quarantine";
    }
    selections.delete(held);
    const matches = pair.every(({ row: next }, index) => {
      const before = prior[index]?.row;
      return (
        before &&
        before.context.versionProbe !== next.context.versionProbe &&
        before.context.version === next.context.version &&
        before.context.byteReads === next.context.byteReads &&
        before.result === next.result &&
        before.options === next.options
      );
    });
    if (matches) {
      versionChecks.set(pair[0].ordinal, { previous: prior[0].row, cause });
      versionChecks.set(pair[1].ordinal, { previous: prior[1].row, cause });
    }
  }
  const used = new Set<string>();
  return (prior: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const version = versionChecks.get(ordinal);
    if (version?.previous === prior) return version.cause;
    const a = prior.context,
      b = row.context,
      entry = a.snapshotEntry;
    if (
      !entry ||
      a.snapshotClaim !== a.claimOperation ||
      !claimedLookup(prior, entry) ||
      !b.holder ||
      !b.fileLock ||
      b.snapshot ||
      b.claimOperation ||
      b.selectedFile ||
      !b.unit ||
      !b.closure ||
      b.port === undefined ||
      a.fileLock !== b.fileLock ||
      a.unit !== b.unit ||
      a.closure !== b.closure ||
      a.port !== b.port ||
      a.mutationIndex !== b.mutationIndex ||
      row.kind !== prior.kind ||
      row.operation !== prior.operation ||
      row.input !== prior.input ||
      row.options !== prior.options ||
      row.sources.length !== 1 ||
      row.sources[0] !== prior.sources[0] ||
      (a.nativeStatus !== "success" && a.nativeStatus !== "ENOENT") ||
      a.nativeStatus !== b.nativeStatus ||
      prior.result !== row.result
    )
      return;
    const admitted = witnessedFileGrant(a, entry),
      journal = journals.get(identity(a));
    const priorOrdinal = prior.ordinals?.filter((n) => n < ordinal).at(-1);
    if (
      !admitted ||
      !journal ||
      journal.sealed === undefined ||
      priorOrdinal === undefined ||
      !(
        admitted.held < priorOrdinal &&
        priorOrdinal < journal.captured &&
        journal.sealed < ordinal
      ) ||
      !publishesFile(writes, b, entry)
    )
      return;
    const key = JSON.stringify([
      b.mutationIndex,
      b.fileLock,
      row.input,
      row.operation,
      row.options,
    ]);
    if (used.has(key)) return;
    used.add(key);
    return journal.kind === "file"
      ? "reconfirmed-the-granted-route-after-backing-up-the-held-file-before-its-publication"
      : "reconfirmed-the-granted-route-after-journaling-the-missing-entry-before-its-creation";
  };
};
