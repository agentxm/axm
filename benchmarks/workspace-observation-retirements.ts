import type { FirstWorkRow } from "./workspace-observation-first-work.js";

interface RetirementMutation {
  readonly operation: string;
  readonly targets: readonly string[];
  readonly retirement?: string | undefined;
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
}

/** The temporary directory is actually allocated, then the claimed original is renamed into it.
 * Each side of the allocation authorizes a different OS action on the same physical route. */
export const retirementRouteChecks = (
  rows: readonly FirstWorkRow[],
  mutations: readonly RetirementMutation[],
) => {
  const allocations = new Map<
    string,
    {
      allocation: number;
      rename: number;
      source: string;
      unit: string;
      closure: string | undefined;
    }
  >();
  const candidates = new Map<string, { index: number; id: string }>();
  const ambiguous = new Set<string>();
  for (const [index, change] of mutations.entries()) {
    const [from, to] = change.targets;
    if (
      change.operation === "mkdtemp" &&
      change.retirement &&
      from &&
      change.targets.length === 1 &&
      /\/\.axm-retired-[^/]+$/u.test(from)
    ) {
      const prior = candidates.get(from + "/entry");
      if (prior) {
        ambiguous.add(prior.id);
        ambiguous.add(change.retirement);
      }
      candidates.set(from + "/entry", { index, id: change.retirement });
    }
    if (
      change.operation !== "rename" ||
      change.targets.length !== 2 ||
      !from ||
      !to ||
      !change.unit
    )
      continue;
    const created = candidates.get(to);
    if (!created || to.startsWith(from + "/") || from === to) continue;
    if (allocations.has(created.id)) ambiguous.add(created.id);
    allocations.set(created.id, {
      allocation: created.index,
      rename: index,
      source: from,
      unit: change.unit,
      closure: change.closure,
    });
  }
  const protectedFiles = new Map<string, FirstWorkRow>();
  for (const row of rows) {
    const c = row.context;
    if (
      !c.retirement ||
      !c.snapshot ||
      !c.snapshotClaim ||
      !c.holder ||
      !c.unit ||
      c.snapshotEntry !== row.sources[0] ||
      c.nativeStatus !== "success" ||
      row.kind !== "metadata" ||
      row.operation !== "lstat" ||
      c.snapshotStage !== "verify" ||
      c.capturedKind !== c.entryKind ||
      (c.entryKind !== "directory" && c.entryKind !== "file") ||
      c.savedEntry !== row.sources[0]
    )
      continue;
    protectedFiles.set(c.retirement, row);
  }
  const consumed = new Set<string>();
  return (previous: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const a = previous.context,
      b = row.context,
      entry = b.retirement && allocations.get(b.retirement);
    if (
      !entry ||
      (b.nativeStatus !== "success" && b.nativeStatus !== "ENOENT") ||
      b.nativeStatus !== a.nativeStatus ||
      !b.retirement ||
      ambiguous.has(b.retirement) ||
      !b.holder ||
      !a.holder ||
      a.unit !== entry.unit ||
      b.unit !== entry.unit ||
      a.closure !== entry.closure ||
      b.closure !== entry.closure ||
      a.retirement !== b.retirement ||
      a.port === undefined ||
      a.port !== b.port ||
      a.mutationIndex === undefined ||
      b.mutationIndex === undefined ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      previous.input !== row.input ||
      previous.result !== row.result ||
      previous.operation !== row.operation ||
      previous.options !== row.options ||
      !["stat", "lstat", "access", "realpath", "readlink"].includes(
        row.operation.replace(/^promises\./u, ""),
      )
    )
      return undefined;
    const source = row.sources[0];
    if (!source) return undefined;
    // Direct entries, route ancestors, and only the two concrete workspace markers on the route.
    const parent = source.replace(/\/(?:axm\.json|\.axm)$/u, "");
    if (
      source !== entry.source &&
      !entry.source.startsWith(parent.endsWith("/") ? parent : parent + "/")
    )
      return undefined;
    const prior = previous.ordinals?.filter((at) => at < ordinal).at(-1);
    if (prior === undefined) return undefined;
    const key = JSON.stringify([
      b.retirement,
      b.retirementStage,
      row.operation,
      row.input,
      row.options,
    ]);
    if (consumed.has(key)) return undefined;
    let cause: string | undefined;
    if (
      a.retirementStage === "select" &&
      b.retirementStage === "rename" &&
      a.mutationIndex <= entry.allocation &&
      b.mutationIndex === entry.allocation + 1 &&
      b.mutationIndex <= entry.rename
    ) {
      cause = "readmitted-the-original-route-after-allocating-its-actual-quarantine";
    } else if (
      a.claimStage === "admit" &&
      a.claimAcquired &&
      a.claimOperation &&
      b.retirementStage === "select" &&
      a.mutationIndex <= b.mutationIndex &&
      b.mutationIndex <= entry.allocation
    ) {
      const capture = protectedFiles.get(b.retirement);
      const at = capture?.ordinals?.[0],
        c = capture?.context;
      const lease = a.claimGrant ?? a.claimHold;
      if (
        capture?.sources[0] === entry.source &&
        c &&
        c.port === a.port &&
        a.snapshotEntry === entry.source &&
        c.snapshot === a.snapshot &&
        c.snapshotClaim === a.claimOperation &&
        c.unit === entry.unit &&
        c.closure === entry.closure &&
        lease?.entry === entry.source &&
        at !== undefined &&
        prior < at &&
        at < ordinal
      )
        cause = "selected-where-to-allocate-quarantine-after-protecting-the-original-entry";
    }
    if (cause) consumed.add(key);
    return cause;
  };
};
