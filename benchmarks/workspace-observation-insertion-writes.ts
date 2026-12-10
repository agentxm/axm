import type { FirstWorkRow } from "./workspace-observation-first-work.js";
import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";

interface NativeWrite {
  readonly operation: string;
  readonly targets: readonly string[];
  readonly fileWriteLock?: string | undefined;
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
}

const keyOf = (lock: string, target: string, unit?: string, closure?: string) =>
  JSON.stringify([lock, target, unit, closure]);

/** Pair real locked baseline and readback payloads with the completed change to that exact native file. */
export const confirmedInsertionWrites = (
  reads: readonly NativePayloadWitness[],
  writes: readonly NativeWrite[],
) => {
  const baselines = new Map<string, NativePayloadWitness>();
  const confirmed = new Map<string, { readonly writeIndex: number; readonly readback: number }>();
  const publishedBaselines = new Map<number, NativePayloadWitness>();
  const counted = new Set<string>();
  for (const read of reads) {
    const gate = read.insertionRead;
    if (
      !gate ||
      !read.holder ||
      !read.unit ||
      !read.closure ||
      read.unexplained ||
      !/readFile(?:Sync)?$/u.test(read.operation) ||
      read.outcome !== "present" ||
      read.sequence === undefined ||
      read.mutation === undefined ||
      read.ordinal === undefined
    )
      continue;
    const key = keyOf(gate.lock, read.target, read.unit, read.closure);
    if (gate.gate === "before") {
      baselines.set(key, read);
      continue;
    }
    const prior = baselines.get(key);
    if (
      !prior ||
      prior.sequence === undefined ||
      prior.mutation === undefined ||
      prior.ordinal === undefined ||
      prior.ordinal >= read.ordinal ||
      prior.mutation + 1 !== read.mutation
    )
      continue;
    const start = prior.sequence,
      end = read.sequence;
    if (start < 0 || end > writes.length || start >= end) continue;
    const offset = writes
      .slice(start, end)
      .findIndex(
        (event) =>
          event.operation === "writeFile" &&
          event.fileWriteLock === gate.lock &&
          event.unit === read.unit &&
          event.closure === read.closure &&
          event.targets.length === 1 &&
          event.targets[0] === read.target,
      );
    if (offset >= 0) {
      confirmed.set(JSON.stringify([key, end]), { writeIndex: start + offset, readback: end });
      if (prior.fileLock === gate.lock) publishedBaselines.set(prior.ordinal, prior);
    }
  }
  return (previous: FirstWorkRow, current: FirstWorkRow) => {
    const a = previous.context,
      b = current.context;
    const baseline =
      b.lastFileRead === undefined ? undefined : publishedBaselines.get(b.lastFileRead);
    const subject = b.insertionIdentity ?? baseline?.target;
    if (
      current.kind !== "metadata" ||
      !/^(?:promises\.)?(?:realpath|lstat|stat)$/u.test(current.operation) ||
      !subject ||
      !b.fileLock ||
      b.port === undefined ||
      !b.unit ||
      !b.closure ||
      b.fileLock !== a.fileLock ||
      b.unit !== a.unit ||
      b.closure !== a.closure ||
      b.port !== a.port ||
      !a.holder ||
      !b.holder ||
      b.nativeStatus !== "success" ||
      a.nativeStatus !== "success" ||
      current.result !== previous.result ||
      a.mutationIndex === undefined ||
      b.mutationIndex === undefined ||
      current.sources.length !== 1 ||
      current.sources[0] !== current.input ||
      (subject !== current.input &&
        !subject.startsWith(current.input.endsWith("/") ? current.input : current.input + "/"))
    )
      return false;
    const key = keyOf(b.fileLock, subject, b.unit, b.closure);
    if (
      baseline &&
      !b.insertionIdentity &&
      !b.snapshot &&
      !b.claimOperation &&
      !b.selectedFile &&
      baseline.target === current.input &&
      baseline.fileLock === b.fileLock &&
      baseline.unit === b.unit &&
      baseline.closure === b.closure &&
      baseline.sequence === a.mutationIndex &&
      a.mutationIndex === b.mutationIndex &&
      a.byteReads !== undefined &&
      b.byteReads === a.byteReads + 1 &&
      a.lastFileRead !== b.lastFileRead
    ) {
      const once = JSON.stringify([key, baseline.ordinal, current.operation, current.options]);
      if (counted.has(once)) return;
      counted.add(once);
      return "reconfirmed-the-native-insertion-container-after-reading-its-exact-locked-baseline";
    }
    if (!b.insertionIdentity) return;
    const proof = confirmed.get(JSON.stringify([key, b.mutationIndex]));
    if (!proof || a.mutationIndex > proof.writeIndex) return false;
    const once = JSON.stringify([
      key,
      proof.readback,
      current.operation,
      current.input,
      current.options,
    ]);
    if (counted.has(once)) return false;
    counted.add(once);
    return "confirmed-the-native-file-and-its-parents-after-the-locked-insertion";
  };
};

interface NativeEvent {
  readonly row: FirstWorkRow;
  readonly ordinal: number;
}

export const stagedDocument = (
  mutations: readonly NativeWrite[],
  at: number,
  c: FirstWorkRow["context"],
) => {
  const stage = mutations[at],
    publication = mutations[at + 1],
    file = publication?.targets[1],
    temporary = stage?.targets[0];
  if (
    (file !== "<workspace>/axm.json" && file !== "<workspace>/axm.lock") ||
    !c.unit ||
    !c.closure ||
    !temporary?.startsWith(file + ".tmp.") ||
    stage?.operation !== "writeFile" ||
    publication?.operation !== "rename" ||
    publication.targets[0] !== temporary ||
    publication.fileWriteLock !== c.fileLock ||
    stage.unit !== c.unit ||
    stage.closure !== c.closure ||
    publication.unit !== c.unit ||
    publication.closure !== c.closure
  )
    return undefined;
  return { file, temporary };
};

/** A structural inverse is chosen against a physical document, its store is
 * consulted, and its physical route and bytes are checked before replacement. */
export const documentReceiptSelections = (
  events: readonly NativeEvent[],
  payloads: ReadonlyMap<number, NativePayloadWitness>,
  mutations: readonly NativeWrite[],
) => {
  const selected = new Map<number, NativeEvent[]>();
  const verified = new Map<number, number>();
  for (const e of events) {
    const { row } = e,
      c = row.context,
      at = c.mutationIndex;
    if (
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      at === undefined ||
      row.kind !== "metadata"
    )
      continue;
    const publication = stagedDocument(mutations, at, c);
    if (!publication) continue;
    const { file } = publication;
    const history = selected.get(at) ?? [];
    selected.set(at, history);
    const held = c.claimGrant ?? c.claimHold;
    if (
      row.operation === "lstat" &&
      row.input === file &&
      c.snapshotEntry === file &&
      c.claimAcquired &&
      c.claimStage === "admit" &&
      c.claimRelation === "entry" &&
      c.claimOperation === c.snapshotClaim &&
      c.snapshotClaim &&
      c.entryKind === "file" &&
      c.nativeStatus === "success" &&
      held !== undefined &&
      held.entry === file &&
      held.read < e.ordinal &&
      (!c.claimGrant ||
        (held.read < c.claimGrant.published && c.claimGrant.published < e.ordinal)) &&
      c.lastFileRead !== undefined
    ) {
      const read = payloads.get(c.lastFileRead);
      if (
        read?.outcome !== "present" ||
        read.unexplained ||
        !read.holder ||
        read.sequence !== at ||
        read.target !== file ||
        read.unit !== c.unit ||
        read.closure !== c.closure ||
        read.fileLock !== c.fileLock ||
        !/readFile(?:Sync)?$/u.test(read.operation)
      )
        continue;
      const receipt = history.filter(
        ({ row: other }) =>
          other.input === "<workspace>/.axm/projection-containers.json" &&
          other.context.port === c.port &&
          other.operation === "lstat" &&
          (other.context.nativeStatus === "success" || other.context.nativeStatus === "ENOENT"),
      );
      const lookup = receipt.at(-1);
      if (!lookup) continue;
      const checks = history.filter(
        ({ row: other }) =>
          other.context.port === c.port &&
          !other.context.claimOperation &&
          other.context.nativeStatus === "success" &&
          ((other.input === file &&
            (other.operation === "lstat" || other.operation === "promises.realpath")) ||
            (other.input === "<workspace>/" && other.operation === "stat")),
      );
      const before = checks.filter((s) => s.ordinal < lookup.ordinal).slice(-3);
      const after = checks.filter((s) => s.ordinal > lookup.ordinal && s.ordinal < held.read);
      if (
        before.length !== 3 ||
        receipt.some((r) => r !== lookup && r.ordinal > (before[0]?.ordinal ?? -1)) ||
        after.length !== 3 ||
        new Set(after.map((s) => s.row.operation)).size !== 3
      )
        continue;
      if (
        !after.every(({ row: right }, i) => {
          const left = before[i]?.row;
          return (
            left &&
            left.input === right.input &&
            left.operation === right.operation &&
            left.result === right.result &&
            left.options === right.options &&
            (right.input !== file ||
              (right.context.lastFileRead !== undefined &&
                right.context.lastFileRead === left.context.lastFileRead &&
                right.context.lastFileRead < (read.ordinal ?? -1)))
          );
        })
      )
        continue;
      for (const [index, item] of after.entries()) {
        const prior = before[index];
        if (prior) verified.set(item.ordinal, prior.ordinal);
      }
    } else if (
      row.input === file ||
      row.input === "<workspace>/" ||
      row.input === "<workspace>/.axm/projection-containers.json"
    ) {
      history.push(e);
    }
  }
  return (previous: FirstWorkRow, ordinal: number) => {
    const expected = verified.get(ordinal);
    return expected !== undefined && previous.ordinals?.includes(expected) === true;
  };
};

/** The journal checked the new file. The structural inverse still needs to
 * capture the physical entry and bytes it will actually name. */
export const documentPublicationReadbacks = (
  events: readonly NativeEvent[],
  payloads: readonly NativePayloadWitness[],
  mutations: readonly NativeWrite[],
) => {
  const sources = new Set<string>();
  const bytes = new Map<number, NativePayloadWitness[]>();
  for (const event of events) {
    const { row } = event,
      c = row.context;
    if (
      row.kind === "metadata" &&
      row.operation === "stat" &&
      /^<workspace>\/axm\.(?:json|lock)\.tmp\./u.test(row.input) &&
      c.holder &&
      c.port !== undefined &&
      c.nativeStatus === "success" &&
      c.mutationIndex !== undefined
    ) {
      sources.add(JSON.stringify([c.unit, c.closure, c.port, c.mutationIndex, row.input]));
    }
  }
  for (const read of payloads) {
    if (
      read.holder &&
      read.outcome === "present" &&
      !read.unexplained &&
      read.scope === undefined &&
      read.ordinal !== undefined &&
      read.sequence !== undefined &&
      /readFile(?:Sync)?$/u.test(read.operation) &&
      (read.target === "<workspace>/axm.json" || read.target === "<workspace>/axm.lock")
    ) {
      const group = bytes.get(read.sequence) ?? [];
      group.push(read);
      bytes.set(read.sequence, group);
    }
  }
  const verified = new Map<number, number>();
  for (const [index, event] of events.entries()) {
    const previous = events[index - 2],
      digest = events[index - 1],
      address = events[index + 1],
      owner = events[index + 2];
    const { row, ordinal } = event,
      c = row.context,
      file = row.input,
      at = c.mutationIndex;
    if (
      (file !== "<workspace>/axm.json" && file !== "<workspace>/axm.lock") ||
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      at === undefined ||
      c.lastFileRead === undefined ||
      row.kind !== "metadata" ||
      row.operation !== "lstat" ||
      c.nativeStatus !== "success" ||
      previous?.row.operation !== row.operation ||
      previous.row.input !== file ||
      previous.row.result !== row.result ||
      previous.row.options !== row.options ||
      previous.row.context.lastFileRead === undefined ||
      previous.row.context.lastFileRead >= c.lastFileRead ||
      digest?.row.kind !== "hash" ||
      digest.row.sources.length !== 1 ||
      digest.row.sources[0] !== file ||
      address?.row.operation !== "promises.realpath" ||
      address.row.input !== file ||
      address.row.context.lastFileRead !== c.lastFileRead ||
      owner?.row.operation !== "stat" ||
      owner.row.input !== "<workspace>/" ||
      ![previous, digest, address, owner].every(
        ({ row: other }) =>
          other.context.unit === c.unit &&
          other.context.closure === c.closure &&
          other.context.port === c.port &&
          other.context.mutationIndex === at &&
          other.context.holder &&
          other.context.fileLock === c.fileLock,
      )
    )
      continue;
    const publication = stagedDocument(mutations, at - 2, c);
    if (
      publication?.file !== file ||
      !sources.has(JSON.stringify([c.unit, c.closure, c.port, at - 1, publication.temporary]))
    )
      continue;
    const reads = (bytes.get(at) ?? []).filter(
      (r) =>
        r.target === file &&
        r.unit === c.unit &&
        r.closure === c.closure &&
        r.fileLock === c.fileLock,
    );
    const journalRead = c.lastFileRead;
    if (
      reads.some((r) => r.ordinal === journalRead) &&
      reads.some((r) => r.ordinal === journalRead + 1)
    )
      verified.set(ordinal, previous.ordinal);
  }
  return (previous: FirstWorkRow, ordinal: number) => {
    const expected = verified.get(ordinal);
    return expected !== undefined && previous.ordinals?.includes(expected) === true;
  };
};

/** The receipt store must be readable before the document rename. Its update
 * selects the live store again after acquiring a real lease for that file. */
export const receiptVersionsAcrossDocumentPublication = (
  events: readonly NativeEvent[],
  mutations: readonly NativeWrite[],
  lockedLookups: ReadonlyMap<number, string>,
) => {
  const store = "<workspace>/.axm/projection-containers.json";
  const previous = new Map<string, readonly NativeEvent[]>();
  const confirmed = new Map<number, number>();
  for (const [index, stat] of events.entries()) {
    const leaf = events[index - 1],
      access = events[index + 1],
      c = stat.row.context;
    const at = c.mutationIndex;
    if (
      leaf?.row.operation !== "lstat" ||
      stat.row.operation !== "promises.stat" ||
      access?.row.operation !== "promises.access" ||
      stat.row.input !== store ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      at === undefined ||
      c.versionProbe === undefined ||
      access.row.context.versionProbe !== c.versionProbe ||
      ![leaf, stat, access].every(
        ({ row }) =>
          row.kind === "metadata" &&
          row.input === store &&
          row.context.nativeStatus === "success" &&
          row.context.holder &&
          row.context.port === c.port &&
          row.context.unit === c.unit &&
          row.context.closure === c.closure &&
          row.context.mutationIndex === at &&
          row.context.fileLock === c.fileLock,
      )
    )
      continue;
    const pair = [stat, access];
    const boundary = (index: number) => JSON.stringify([c.port, c.unit, c.closure, index]);
    if (lockedLookups.has(leaf.ordinal) && c.fileLock) {
      const prior = previous.get(boundary(at - 2));
      if (prior && prior[0]?.row.context.fileLock !== c.fileLock) {
        for (const [i, event] of pair.entries()) {
          const other = prior[i];
          if (
            other &&
            event.row.result === other.row.result &&
            event.row.options === other.row.options
          )
            confirmed.set(event.ordinal, other.ordinal);
        }
      }
    }
    if (stagedDocument(mutations, at, c)) previous.set(boundary(at), pair);
  }
  return (before: FirstWorkRow, ordinal: number) => {
    const match = confirmed.get(ordinal);
    return match !== undefined && before.ordinals?.includes(match) === true;
  };
};
