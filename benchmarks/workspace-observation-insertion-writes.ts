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
    if (offset >= 0)
      confirmed.set(JSON.stringify([key, end]), { writeIndex: start + offset, readback: end });
  }
  return (previous: FirstWorkRow, current: FirstWorkRow) => {
    const a = previous.context,
      b = current.context;
    const subject = b.insertionIdentity;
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
    return true;
  };
};

/** A structural inverse is chosen against a physical document, its store is
 * consulted, and its physical route and bytes are checked before replacement. */
export const documentReceiptSelections = (
  events: readonly { readonly ordinal: number; readonly row: FirstWorkRow }[],
  payloads: ReadonlyMap<number, NativePayloadWitness>,
  mutations: readonly NativeWrite[],
) => {
  type Event = (typeof events)[number];
  const selected = new Map<number, Event[]>();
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
    const stage = mutations[at],
      publication = mutations[at + 1];
    const file = publication?.targets[1],
      temporary = stage?.targets[0];
    if (
      (file !== "<workspace>/axm.json" && file !== "<workspace>/axm.lock") ||
      publication?.operation !== "rename" ||
      stage?.operation !== "writeFile" ||
      !temporary?.startsWith(file + ".tmp.") ||
      publication.targets[0] !== temporary ||
      stage.unit !== c.unit ||
      stage.closure !== c.closure ||
      publication.unit !== c.unit ||
      publication.closure !== c.closure ||
      c.fileLock !== publication.fileWriteLock
    )
      continue;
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
