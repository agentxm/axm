import type { FirstWorkRow } from "./workspace-observation-first-work.js";

const root = "<workspace>/";
const layoutReads = (rows: readonly FirstWorkRow[]) => {
  const operations = new Map<string, Map<string, FirstWorkRow>>();
  const children: Array<{ ordinal: number; port: number | undefined }> = [];
  const duplicate = new Set<string>();
  for (const row of rows) {
    if (row.kind !== "metadata" || row.sources.length !== 1) continue;
    const context = row.context;
    const [ordinal] = row.ordinals ?? [];
    if (ordinal === undefined) continue;
    const file = row.sources[0];
    if (
      row.operation === "lstat" &&
      file?.startsWith(root) &&
      file !== root &&
      !file.slice(root.length).includes("/") &&
      context.owner === "Workspace.validateAuthoredRoot" &&
      context.scope === undefined &&
      (context.nativeStatus === "ENOENT" || context.nativeStatus === "success")
    )
      children.push({ ordinal, port: context.port });
    const id = context.namespaceProbe;
    if (id && row.count !== 1) duplicate.add(id);
    if (
      !id ||
      !context.layoutNamespace ||
      file !== root ||
      context.nativeStatus !== "success" ||
      (row.operation !== "promises.stat" && row.operation !== "promises.access")
    )
      continue;
    const probes = operations.get(id) ?? new Map();
    if (probes.has(row.operation)) duplicate.add(id);
    probes.set(row.operation, row);
    operations.set(id, probes);
  }
  for (const id of duplicate) operations.delete(id);
  return { operations, children };
};

/** Bootstrap recorded native no-follow facts for direct children. Its next
 * reader confirms the namespace and search permission before using them. */
export const confirmedAuthoredRootNamespace = (rows: readonly FirstWorkRow[]) => {
  const { operations, children } = layoutReads(rows);
  const selected = [...operations.values()].filter(
    (pair) =>
      pair.size === 2 &&
      [...pair.values()].every(
        (row) => row.context.layoutNamespace === "selected" && row.context.scope === undefined,
      ),
  );
  const used = new Set<string>();
  return (row: FirstWorkRow, ordinal: number) => {
    const context = row.context;
    if (
      context.layoutNamespace !== "confirmed" ||
      context.scope === undefined ||
      !context.active ||
      !context.boundPort ||
      !context.observations ||
      !context.namespaceProbe ||
      row.sources[0] !== root
    )
      return false;
    const pair = operations.get(context.namespaceProbe);
    if (!pair || pair.size !== 2 || pair.get(row.operation) !== row) return false;
    const id = row.operation;
    if (used.has(id)) return false;
    const initial = selected.find((probes) =>
      [...probes].every(([operation, first]) => {
        const checked = pair.get(operation);
        const at = first.ordinals?.[0];
        const confirmation = checked?.ordinals?.[0];
        return (
          first.context.port !== undefined &&
          first.context.port === context.namespaceSourcePort &&
          checked?.context.namespaceSourcePort === context.namespaceSourcePort &&
          confirmation !== undefined &&
          checked?.context.layoutNamespace === "confirmed" &&
          checked.context.scope === context.scope &&
          checked.context.port === context.port &&
          checked.result === first.result &&
          checked.options === first.options &&
          at !== undefined &&
          children.some(
            (child) =>
              child.port === first.context.port &&
              at < child.ordinal &&
              child.ordinal < Math.min(ordinal, confirmation),
          )
        );
      }),
    );
    if (!initial) return false;
    used.add(id);
    return true;
  };
};

/** The saved negative belongs to the previous directory version. A changed
 * namespace requires a fresh child lookup until the new phase has listed it. */
export const changedRootEntryChecks = (rows: readonly FirstWorkRow[]) => {
  const { operations } = layoutReads(rows);
  const namespaces = [...operations.values()].flatMap((pair) => {
    const stat = pair.get("promises.stat"),
      access = pair.get("promises.access");
    if (
      !stat ||
      !access ||
      stat.context.port === undefined ||
      stat.context.scope !== access.context.scope ||
      stat.context.layoutNamespace !== access.context.layoutNamespace ||
      stat.context.port !== access.context.port ||
      stat.context.namespaceSourcePort !== access.context.namespaceSourcePort
    )
      return [];
    const from = stat.ordinals?.[0],
      to = access.ordinals?.[0];
    return from !== undefined && to !== undefined && from < to ? [{ stat, access, from, to }] : [];
  });
  const available = (row: FirstWorkRow, ordinal: number) =>
    namespaces.find(
      ({ stat, to }) =>
        stat.context.scope === row.context.scope &&
        stat.context.port === row.context.port &&
        to < ordinal,
    );
  const consumed = new Set<string>();
  return (before: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const current = row.context,
      prior = before.context,
      source = row.sources[0];
    if (
      row.kind !== "metadata" ||
      row.operation !== "lstat" ||
      row.sources.length !== 1 ||
      !source ||
      !/^<workspace>\/[^/]+$/u.test(source) ||
      current.owner !== "Workspace.validateAuthoredRoot" ||
      prior.owner !== current.owner ||
      prior.nativeStatus !== "ENOENT" ||
      current.nativeStatus !== "ENOENT" ||
      !current.active ||
      !current.observations ||
      !current.boundPort ||
      current.scope === undefined ||
      prior.scope === current.scope ||
      current.parentListedInPhase !== false
    )
      return false;
    const previous = before.ordinals?.filter((n) => n < ordinal).at(-1);
    if (previous === undefined) return false;
    const old = available(before, previous),
      now = available(row, ordinal);
    if (
      !old ||
      !now ||
      now.from <= previous ||
      now.stat.context.layoutNamespace !== "confirmed" ||
      (old.stat.context.layoutNamespace === "selected"
        ? old.stat.context.port
        : old.stat.context.namespaceSourcePort) !== now.stat.context.namespaceSourcePort ||
      now.stat.context.namespaceSourcePort === undefined ||
      now.stat.result === old.stat.result ||
      now.stat.options !== old.stat.options ||
      now.access.options !== old.access.options ||
      now.access.result !== old.access.result
    )
      return false;
    const key = JSON.stringify([current.scope, source]);
    if (consumed.has(key)) return false;
    consumed.add(key);
    return true;
  };
};
