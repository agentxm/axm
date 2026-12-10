import type { FirstWorkRow } from "./workspace-observation-first-work.js";

/** Two native directory versions must bracket the missing lexical marker entries.
 * Match the results from the filesystem that owns the version and require one
 * check of each exact child. A later lookup in the same span earns no credit. */
export const markerVersionFences = (rows: readonly FirstWorkRow[]) => {
  const calls = new Map<string, Array<{ row: FirstWorkRow; ordinal: number }>>();
  for (const row of rows) {
    const id = row.context.markerCapture;
    if (!id || row.kind !== "metadata") continue;
    const events = calls.get(id) ?? [];
    for (const ordinal of row.ordinals ?? []) events.push({ row, ordinal });
    calls.set(id, events);
  }
  const confirmed = new Set<number>();
  for (const events of calls.values()) {
    if (events.length !== 4) continue;
    const [first, settings, runtime, last] = events.sort((a, b) => a.ordinal - b.ordinal);
    if (!first || !settings || !runtime || !last) continue;
    const source = first.row.sources[0];
    if (
      !source ||
      !events.every(
        ({ row }) =>
          row.sources.length === 1 &&
          row.context.port !== undefined &&
          row.context.port === first.row.context.versionSourcePort &&
          row.context.port === row.context.versionSourcePort,
      )
    )
      continue;
    const prefix = source.endsWith("/") ? source : source + "/";
    if (
      first.row.operation === "promises.stat" &&
      last.row.operation === first.row.operation &&
      last.row.sources[0] === source &&
      first.row.options === last.row.options &&
      first.row.result === last.row.result &&
      first.row.context.nativeStatus === "success" &&
      last.row.context.nativeStatus === "success" &&
      settings.row.operation === "lstat" &&
      settings.row.sources[0] === prefix + "axm.json" &&
      runtime.row.operation === "lstat" &&
      runtime.row.sources[0] === prefix + ".axm" &&
      settings.row.context.nativeStatus === "ENOENT" &&
      runtime.row.context.nativeStatus === "ENOENT"
    )
      confirmed.add(last.ordinal);
  }
  return confirmed;
};
