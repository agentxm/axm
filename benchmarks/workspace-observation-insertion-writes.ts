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
