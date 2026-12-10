import { hash } from "node:crypto";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";
import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";
import { publishedPackageAt } from "./workspace-observation-directory-publication.js";

interface Write {
  readonly operation: string;
  readonly targets: readonly string[];
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
}

/** Join the scratch measurement to the actual directory or file copied under the write lock.
 * A staging publication without the matching physical source read cannot establish the join. */
export const acquiredCopySelections = (
  reads: ReadonlyArray<NativePayloadWitness>,
  writes: ReadonlyArray<Write>,
) => {
  const listings = new Set(
    reads
      .filter((r) => !r.holder && r.outcome === "present" && /readdir(?:Sync)?$/u.test(r.operation))
      .map((r) => r.target),
  );
  const copies = new Set<string>();
  const key = (root: string, entry: string, unit: string, closure: string, start: number) =>
    JSON.stringify([root, entry, unit, closure, start]);
  for (const root of reads) {
    if (
      !root.holder ||
      !root.treeRoot ||
      !root.treeOperand ||
      !root.unit ||
      !root.closure ||
      !root.target.startsWith("<selected-tree>/") ||
      !listings.has(root.target) ||
      root.outcome !== "present" ||
      !/readdir(?:Sync)?$/u.test(root.operation) ||
      root.sequence === undefined
    )
      continue;
    const first = root.sequence;
    const staging = writes[first - 1];
    const directory = staging?.targets[0];
    if (
      !directory?.endsWith(".axm-staging") ||
      staging?.operation !== "mkdir" ||
      staging.targets.length !== 1 ||
      staging.unit !== root.unit ||
      staging.closure !== root.closure
    )
      continue;
    const publication = writes.findIndex(
      (_, i) =>
        i >= first &&
        publishedPackageAt(writes, i + 1, root.unit, root.closure) ===
          directory.slice(0, -".axm-staging".length),
    );
    if (publication < first) continue;
    copies.add(key(root.treeOperand, root.target, root.unit, root.closure, first));
    for (let i = first; i < publication; i++) {
      const write = writes[i],
        target = write?.targets[0];
      if (
        !write ||
        !target ||
        !target.startsWith(directory + "/") ||
        write.targets.length !== 1 ||
        write.unit !== root.unit ||
        write.closure !== root.closure ||
        (write.operation !== "mkdir" && write.operation !== "chmod")
      )
        continue;
      const relative = target.slice(directory.length + 1).split("/");
      const source =
        root.target +
        "/" +
        relative.map((name) => hash("sha256", name, "hex").slice(0, 24)).join("/");
      if (!listings.has(source.slice(0, source.lastIndexOf("/")))) continue;
      const copied = reads.some(
        (r) =>
          r.holder &&
          r.unit === root.unit &&
          r.closure === root.closure &&
          r.treeOperand === root.treeOperand &&
          r.target === source &&
          r.sequence !== undefined &&
          r.sequence >= first &&
          r.sequence <= i &&
          (write.operation === "mkdir"
            ? r.outcome === "present" && /readdir(?:Sync)?$/u.test(r.operation)
            : r.operation === "open"),
      );
      if (copied) copies.add(key(root.treeOperand, source, root.unit, root.closure, first));
    }
  }
  const accepted = new Set<string>();
  return (before: FirstWorkRow, current: FirstWorkRow) => {
    const a = before.context,
      b = current.context;
    if (
      a.holder ||
      !b.holder ||
      a.registryStage !== "before-acquisition" ||
      !a.readExecution ||
      a.readExecution !== b.readExecution ||
      a.port === undefined ||
      a.port !== b.port ||
      !b.treeOperand ||
      !b.unit ||
      !b.closure ||
      b.mutationIndex === undefined ||
      before.kind !== "metadata" ||
      current.kind !== "metadata" ||
      !["stat", "lstat"].includes(current.operation) ||
      before.operation !== current.operation ||
      before.options !== current.options ||
      before.result !== current.result ||
      before.input !== current.input ||
      a.nativeStatus !== "success" ||
      b.nativeStatus !== "success" ||
      before.sources.length !== 1 ||
      current.sources.length !== 1 ||
      before.sources[0] !== before.input ||
      current.sources[0] !== current.input
    )
      return false;
    const selection = key(b.treeOperand, current.input, b.unit, b.closure, b.mutationIndex);
    if (!copies.has(selection) || accepted.has(selection)) return false;
    accepted.add(selection);
    return true;
  };
};

/** Actual mkdir, absent output selections, and chmod/rename bound the two checks
 * of the same native destination directory. An added root check gets no credit. */
export const confirmedCopyRoots = (
  events: ReadonlyArray<{ readonly ordinal: number; readonly row: FirstWorkRow }>,
  writes: ReadonlyArray<Write>,
) => {
  const result = new Set<number>();
  for (const [end, publication] of writes.entries()) {
    const root = publication.targets[0];
    if (!root || !publishedPackageAt(writes, end + 1, publication.unit, publication.closure))
      continue;
    let start = end - 1;
    while (start >= 0 && !writes[start]?.targets.includes(root)) start--;
    const made = writes[start];
    if (
      made?.operation !== "mkdir" ||
      made.targets.length !== 1 ||
      made.unit !== publication.unit ||
      made.closure !== publication.closure
    )
      continue;
    const selections = events.filter(
      ({ row }) =>
        row.context.holder &&
        row.context.unit === publication.unit &&
        row.context.closure === publication.closure &&
        row.context.mutationIndex === start + 1 &&
        row.kind === "metadata" &&
        row.operation.replace(/^promises\./u, "") === "lstat" &&
        row.sources.length === 1 &&
        row.sources[0] === row.input,
    );
    const statuses = selections.filter(
      ({ row }) => row.input === root && row.context.nativeStatus === "success",
    );
    const [before, after] = statuses;
    if (
      statuses.length !== 2 ||
      !before ||
      !after ||
      before.row.result !== after.row.result ||
      before.row.options !== after.row.options
    )
      continue;
    const directWrites = new Set(
      writes
        .slice(start + 1, end)
        .filter(
          (write) =>
            write.operation === "chmod" &&
            write.unit === publication.unit &&
            write.closure === publication.closure,
        )
        .flatMap((write) => write.targets),
    );
    if (
      selections.some(
        ({ ordinal, row }) =>
          ordinal > before.ordinal &&
          ordinal < after.ordinal &&
          row.input.startsWith(root + "/") &&
          row.context.nativeStatus === "ENOENT" &&
          directWrites.has(row.input),
      )
    )
      result.add(after.ordinal);
  }
  return result;
};
