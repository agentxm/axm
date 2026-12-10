import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

interface NativeEvent {
  readonly ordinal: number;
  readonly row: FirstWorkRow;
}

interface NativeMutation {
  readonly operation: string;
  readonly targets: readonly string[];
  readonly symlinkSource?: string | undefined;
  readonly createdExclusiveFile?: true | undefined;
}

/** Initial capture and cleanup each select the same created native object. Only a
 * witnessed exclusive file, real link to that file, both successful reads and
 * both removals establish that lifetime. No product spans or filenames are needed. */
export function* temporaryLinkLifetimes<
  Read extends Pick<
    NativePayloadWitness,
    "target" | "scope" | "operation" | "sequence" | "outcome"
  >,
>(mutations: readonly NativeMutation[], reads: readonly Read[]) {
  const touches = (write: NativeMutation, target: string) => write.targets.includes(target);
  const remove = (write: NativeMutation) =>
    write.operation === "rm" || write.operation === "unlink";
  for (const [linkIndex, mutation] of mutations.entries()) {
    const link = mutation.targets[0];
    const file = mutation.symlinkSource;
    if (mutation.operation !== "symlink" || !link || !file || file === link) continue;
    let create = linkIndex - 1;
    while (create >= 0 && !mutations[create]?.targets.includes(file)) create--;
    const exclusive = mutations[create];
    if (!exclusive?.createdExclusiveFile || exclusive.operation !== "writeFile") continue;
    const unlink = mutations.findIndex((write, i) => i > linkIndex && touches(write, link));
    const cleanup = mutations.findIndex((write, i) => i > linkIndex && touches(write, file));
    const unlinkMutation = mutations[unlink],
      cleanupMutation = mutations[cleanup];
    if (
      !unlinkMutation ||
      !cleanupMutation ||
      unlink >= cleanup ||
      !remove(unlinkMutation) ||
      !remove(cleanupMutation)
    )
      continue;
    const readBetween = (target: string, after: number, before: number) =>
      reads.filter(
        (read) =>
          read.target === target &&
          read.outcome === "present" &&
          /readFile(?:Sync)?$/u.test(read.operation) &&
          read.sequence !== undefined &&
          after < read.sequence &&
          read.sequence <= before,
      );
    const through = readBetween(link, linkIndex, unlink);
    const direct = readBetween(file, unlink, cleanup);
    const throughLink = through[0];
    const beforeRemoval = direct[0];
    if (
      through.length === 1 &&
      direct.length === 1 &&
      throughLink?.scope &&
      beforeRemoval?.scope?.id === throughLink.scope.id
    ) {
      yield {
        file,
        link,
        create,
        linkIndex,
        unlink,
        cleanup,
        throughLink,
        beforeRemoval,
        scope: throughLink.scope.id,
      };
    }
  }
}

export const confirmedTemporaryLinkChecks = (
  events: readonly NativeEvent[],
  mutations: readonly NativeMutation[],
  reads: readonly NativePayloadWitness[],
) => {
  const checks = new Map<number, string>();
  for (const { file, link, create, linkIndex, unlink, cleanup, scope } of temporaryLinkLifetimes(
    mutations,
    reads,
  )) {
    const selects = (target: string, op: string, after: number, before: number) =>
      events.filter(
        ({ row }) =>
          row.kind === "metadata" &&
          row.sources.length === 1 &&
          row.sources[0] === target &&
          row.operation.replace(/^promises\./u, "") === op &&
          row.context.scope === scope &&
          row.context.active === false &&
          row.context.nativeStatus === "success" &&
          row.context.mutationIndex !== undefined &&
          after < row.context.mutationIndex &&
          row.context.mutationIndex <= before,
      );
    const linkStatuses = selects(link, "lstat", linkIndex, unlink);
    const [first, last] = linkStatuses;
    if (
      linkStatuses.length === 2 &&
      first &&
      last &&
      first.row.result === last.row.result &&
      first.row.context.byteReads === 0 &&
      last.row.context.byteReads === 1 &&
      selects(link, "readlink", linkIndex, unlink).some((event) => event.ordinal > last.ordinal)
    ) {
      checks.set(
        last.ordinal,
        "confirmed-the-created-link-after-its-referent-was-read-and-before-removal",
      );
    }
    for (const op of ["lstat", "realpath"]) {
      const original = selects(file, op, create, linkIndex);
      const current = selects(file, op, unlink, cleanup);
      const before = original[0],
        after = current[0];
      if (
        original.length === 1 &&
        current.length === 1 &&
        before &&
        after &&
        before.row.result === after.row.result &&
        before.ordinal < after.ordinal
      )
        checks.set(
          after.ordinal,
          "confirmed-the-created-file-after-its-link-was-removed-and-before-cleanup",
        );
    }
  }
  return checks;
};
