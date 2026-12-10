import { constants } from "node:fs";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

type Event = { readonly ordinal: number; readonly row: FirstWorkRow };
const op = (row: FirstWorkRow) => row.operation.replace(/^promises\./u, "");

/** A verified link census physically listed this directory, selected these
 * referents, and observed the same readable/searchable native version on both
 * sides. A later check must return the same stat and access results. */
export const retainedDirectoryLinkChecks = (events: readonly Event[]) => {
  type Fence = { stat: Event; access: Event };
  type Census = { fence: Fence; referents: Set<string> };
  const pending = new Map<string, Event>(),
    before = new Map<string, Fence>();
  const captured = new Map<string, Set<string>>(),
    saved = new Map<string, Census>();
  const checked = new Map<number, Set<string>>();
  const readSearch = '["' + (constants.R_OK | constants.X_OK).toString() + '",';
  const phaseKey = (row: FirstWorkRow, directory: string) =>
    JSON.stringify([
      row.context.readExecution,
      row.context.unit,
      row.context.closure,
      row.context.port,
      row.context.mutationIndex,
      directory,
    ]);
  for (const event of events) {
    const { row } = event,
      c = row.context,
      operation = op(row);
    if (
      row.kind !== "metadata" ||
      !c.readExecution ||
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      c.nativeStatus !== "success" ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input
    )
      continue;
    if (
      operation === "readlink" &&
      c.listedNativeLink &&
      c.linkCensus?.stage === "capture" &&
      c.nativeLinkReferent
    ) {
      const id = phaseKey(row, row.input.slice(0, row.input.lastIndexOf("/")));
      const links = captured.get(id);
      if (links) links.add(c.nativeLinkReferent);
      continue;
    }
    const stage = c.contentGuard;
    if (stage !== "before-list" && stage !== "after-list") continue;
    const id = phaseKey(row, row.input),
      guard = JSON.stringify([id, stage]),
      directory = JSON.stringify([c.readExecution, c.port, row.input]);
    if (operation === "stat") {
      pending.set(guard, event);
      continue;
    }
    if (operation !== "access" || !row.options.startsWith(readSearch)) continue;
    const stat = pending.get(guard);
    pending.delete(guard);
    if (
      !stat ||
      stat.ordinal >= event.ordinal ||
      c.directoryReads === undefined ||
      c.directoryReads !== stat.row.context.directoryReads
    )
      continue;
    const fence = { stat, access: event };
    const same = (other: Fence) =>
      other.stat.row.result === stat.row.result &&
      other.stat.row.options === stat.row.options &&
      other.access.row.result === row.result &&
      other.access.row.options === row.options;
    if (stage === "before-list") {
      before.set(id, fence);
      captured.set(id, new Set());
      const retained = saved.get(directory);
      if (retained && same(retained.fence)) {
        checked.set(stat.ordinal, retained.referents);
        checked.set(event.ordinal, retained.referents);
      } else saved.delete(directory);
    } else {
      const start = before.get(id),
        refs = captured.get(id);
      before.delete(id);
      captured.delete(id);
      if (
        !start ||
        !refs?.size ||
        !same(start) ||
        start.access.row.context.directoryReads === undefined ||
        start.access.row.context.directoryReads + 1 !== c.directoryReads
      )
        continue;
      saved.set(directory, { fence, referents: refs });
      checked.set(stat.ordinal, refs);
      checked.set(event.ordinal, refs);
    }
  }
  return checked;
};
