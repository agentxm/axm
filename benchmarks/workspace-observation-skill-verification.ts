import { retainedDirectoryLinkChecks } from "./workspace-observation-directory-versions.js";
import { publishedPackageAt } from "./workspace-observation-directory-publication.js";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

type NativeWorkEvent = { readonly row: FirstWorkRow; readonly ordinal: number };
const primitive = (row: FirstWorkRow) => row.operation.replace(/^promises\./u, "");
const owner = (row: FirstWorkRow) => JSON.stringify([row.context.unit, row.context.closure]);
const inventory = (c: FirstWorkRow["context"]) =>
  c.owner === "axm.projection.skill-inventory" ||
  (c.owner === "axm.projection.select-skill-entries" && c.selectingSkillEntries !== undefined);

/** Replacing a canonical package changes what its existing native links authorize.
 * Match the completed native rename to a successful readlink in the same closure.
 * A live namespace decision can use each of its route operands once. */
export const publishedLinkAdmissions = (
  events: readonly NativeWorkEvent[],
  writes: ReadonlyArray<{
    operation: string;
    targets: readonly string[];
    unit?: string | undefined;
    closure?: string | undefined;
  }>,
) => {
  const subject = (row: FirstWorkRow) =>
    JSON.stringify([owner(row), row.context.port, row.context.skillPlacementTarget]);
  const links = new Map<string, { target: string; source: string; index: number }>();
  const inventoryLinks = new Map<string, string>();
  const inventoryKey = (row: FirstWorkRow) =>
    JSON.stringify([row.context.readExecution, row.context.scope, row.context.port, row.input]);
  const seen = new Map<string, number>();
  const checkKey = (row: FirstWorkRow) =>
    JSON.stringify([subject(row), primitive(row), row.input, row.options]);
  for (const { row, ordinal } of events) {
    const c = row.context;
    if (
      c.active &&
      c.holder &&
      !c.unit &&
      c.scope !== undefined &&
      c.readExecution &&
      primitive(row) === "readlink" &&
      c.nativeStatus === "success" &&
      c.nativeLinkReferent
    )
      inventoryLinks.set(inventoryKey(row), c.nativeLinkReferent);
    if (
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      !c.skillPlacementTarget ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input
    )
      continue;
    const key = checkKey(row);
    if (!seen.has(key)) seen.set(key, ordinal);
    const sequence = c.mutationIndex;
    if (
      primitive(row) !== "readlink" ||
      row.input !== c.skillPlacementTarget ||
      !c.nativeLinkReferent ||
      c.nativeStatus !== "success" ||
      sequence === undefined ||
      sequence < 1
    )
      continue;
    const installed = publishedPackageAt(writes, sequence, c.unit, c.closure);
    if (installed && c.nativeLinkReferent.startsWith(installed + "/")) {
      links.set(subject(row), {
        target: row.input,
        source: c.nativeLinkReferent,
        index: sequence - 1,
      });
    }
  }
  return (prior: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const link = links.get(subject(row));
    const a = prior.context,
      b = row.context;
    if (
      !link ||
      seen.get(checkKey(row)) !== ordinal ||
      a.mutationIndex === undefined ||
      a.mutationIndex > link.index ||
      b.mutationIndex !== link.index + 1 ||
      !["lstat", "stat", "realpath", "readlink", "access"].includes(primitive(row)) ||
      !["success", "ENOENT"].includes(b.nativeStatus ?? "") ||
      prior.result !== row.result
    )
      return false;
    const source = row.input;
    if (a.port !== b.port)
      return (
        source === link.target &&
        prior.input === source &&
        primitive(prior) === primitive(row) &&
        prior.options === row.options &&
        a.readExecution !== undefined &&
        a.readExecution === b.readExecution &&
        inventoryLinks.get(inventoryKey(prior)) === link.source &&
        (primitive(row) === "lstat" || primitive(row) === "readlink")
      );
    if (/\/(?:axm\.json|\.axm)$/u.test(source)) {
      const directory = source.slice(0, source.lastIndexOf("/"));
      return link.target.startsWith(directory + "/");
    }
    return (
      source === link.target ||
      source === link.source ||
      link.target.startsWith(source.endsWith("/") ? source : source + "/")
    );
  };
};

/** The directory grouping chooses distinct physical parents. The publisher then
 * admits the child (retained link to a restored package or an absent target to
 * which it actually added a symlink). The grouping cannot grant this write. */
export const groupedSkillPlacements = (
  events: readonly NativeWorkEvent[],
  writes: readonly {
    readonly operation: string;
    readonly targets: readonly string[];
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
    readonly skillPlacement?: { readonly source: string } | undefined;
  }[],
) => {
  const group = (row: FirstWorkRow) =>
    JSON.stringify([row.context.readExecution, owner(row), row.context.mutationIndex]);
  const subject = (row: FirstWorkRow) =>
    JSON.stringify([group(row), row.context.skillPlacementTarget]);
  const parents = new Map<string, Set<string>>();
  const selected = new Map<string, number>();
  const admitted = new Set<string>();
  const movedSources = new Set<string>();
  const first = new Map<string, number>();
  for (const { row, ordinal } of events) {
    const c = row.context,
      target = c.skillPlacementTarget,
      index = c.mutationIndex;
    if (
      !c.holder ||
      !c.readExecution ||
      !c.unit ||
      !c.closure ||
      index === undefined ||
      !target ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input
    )
      continue;
    const id = subject(row),
      directory = target.slice(0, target.lastIndexOf("/")),
      operation = primitive(row);
    if (
      operation === "lstat" &&
      row.input === target &&
      !selected.has(id) &&
      (c.nativeStatus === "success" || c.nativeStatus === "ENOENT")
    ) {
      selected.set(id, ordinal);
      const values = parents.get(group(row)) ?? new Set<string>();
      values.add(directory);
      parents.set(group(row), values);
      if (
        c.nativeStatus === "ENOENT" &&
        writes
          .slice(index)
          .some(
            (w) =>
              w.unit === c.unit &&
              w.closure === c.closure &&
              w.operation === "symlink" &&
              w.targets.length === 1 &&
              w.targets[0] === target &&
              w.skillPlacement?.source.startsWith("<workspace>/"),
          )
      )
        admitted.add(id);
    }
    if (
      operation === "realpath" &&
      row.input === directory &&
      c.nativeStatus === "success" &&
      !first.has(id)
    )
      first.set(id, ordinal);
    if (
      operation === "readlink" &&
      row.input === target &&
      c.nativeStatus === "success" &&
      c.nativeLinkReferent
    ) {
      if (!c.nativeLinkReferent.endsWith("/src")) continue;
      const root = c.nativeLinkReferent.slice(0, -4);
      let publishedThrough = index;
      while (publishedThrough > 0) {
        const cleanup = writes[publishedThrough - 1];
        if (
          cleanup?.operation !== "rm" ||
          cleanup.unit !== c.unit ||
          cleanup.closure !== c.closure ||
          cleanup.targets.length !== 1 ||
          cleanup.targets[0] !== root + ".axm-backup"
        )
          break;
        publishedThrough--;
      }
      if (publishedPackageAt(writes, publishedThrough, c.unit, c.closure) === root) {
        admitted.add(id);
        continue;
      }
      // The single retained output can point to a tree this same unit moved.
      // Check both sides of its actual rename and the failed follow on the link.
      const relocated = writes.findIndex(
        (w, i) =>
          i < index &&
          w.operation === "rename" &&
          w.unit === c.unit &&
          w.closure === c.closure &&
          w.targets.length === 2 &&
          w.targets[0] === root,
      );
      const to = writes[relocated]?.targets[1];
      if (!to) continue;
      const member = c.nativeLinkReferent;
      const location = to + member.slice(root.length);
      const beforeMove = events.some(
        ({ row: earlier }) =>
          earlier.input === member &&
          primitive(earlier) === "lstat" &&
          earlier.context.nativeStatus === "success" &&
          earlier.context.mutationIndex !== undefined &&
          earlier.context.mutationIndex <= relocated,
      );
      const afterMove = (path: string, op: string, result: string) =>
        events.some(
          ({ row: next, ordinal: when }) =>
            when > ordinal &&
            subject(next) === id &&
            next.input === path &&
            primitive(next) === op &&
            next.context.nativeStatus === result,
        );
      if (
        beforeMove &&
        afterMove(target, "stat", "ENOENT") &&
        afterMove(member, "lstat", "ENOENT") &&
        afterMove(location, "lstat", "success")
      )
        movedSources.add(id);
    }
  }
  return (before: FirstWorkRow, after: FirstWorkRow, ordinal: number) => {
    const c = after.context,
      id = subject(after),
      entry = selected.get(id),
      earlier = before.ordinals?.filter((n) => n < ordinal).at(-1);
    return (
      earlier !== undefined &&
      entry !== undefined &&
      earlier < entry &&
      entry < ordinal &&
      first.get(id) === ordinal &&
      ((admitted.has(id) && (parents.get(group(after))?.size ?? 0) > 1) || movedSources.has(id)) &&
      c.skillPlacementTarget?.slice(0, c.skillPlacementTarget.lastIndexOf("/")) === after.input &&
      group(before) === group(after) &&
      before.context.port === c.port &&
      !before.context.skillPlacementTarget &&
      before.context.owner === "SkillManager.materializeInstall" &&
      before.input === after.input &&
      primitive(before) === "realpath" &&
      before.result === after.result &&
      before.options === after.options &&
      before.context.nativeStatus === "success"
    );
  };
};

/** Actual successful native link selections on both sides of the materializer opening its accepted row. */
const verifiedSkillLinks = (
  events: readonly NativeWorkEvent[],
  writes: Parameters<typeof publishedPackageAt>[0],
) => {
  type Link = { result: string; ordinal: number; referent: string | undefined };
  const published = new Map<string, Link>();
  const observed = new Map<string, Link>();
  const comparisons = new Map<string, number>();
  const subjects = new Map<string, Set<string>>();
  const retainedLinks = new Map<string, number>();
  const directoryVersions = retainedDirectoryLinkChecks(events);
  const verifiedNamespaces = new Map<
    string,
    { root: string; ordinal: number; placed: number; inspected: number }
  >();
  const nextNamespaces = new Map<string, { root: string; ordinal: number }>();
  const namespaceKey = (row: FirstWorkRow, parent: string) =>
    JSON.stringify([owner(row), row.context.readExecution, row.context.mutationIndex, parent]);
  const restoredPackages = new Map<
    string,
    { root: string; placed: number; inspected: number; verified: number }
  >();
  const unitAt = (row: FirstWorkRow) => JSON.stringify([owner(row), row.context.mutationIndex]);
  for (const { row, ordinal } of events) {
    const c = row.context,
      target = row.sources[0];
    if (
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.nativeStatus !== "success" ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      !target
    )
      continue;
    const unit = owner(row);
    if (
      target === "<workspace>/axm.lock" &&
      primitive(row) === "stat" &&
      c.documentUse === "compare" &&
      c.acceptedWriter
    ) {
      comparisons.set(JSON.stringify([unit, c.acceptedWriter]), ordinal);
      continue;
    }
    if (primitive(row) !== "readlink" || !target.startsWith("<workspace>/")) continue;
    const key = JSON.stringify([unit, target]);
    const witness = { result: row.result, ordinal, referent: c.nativeLinkReferent };
    if (c.owner === "axm.publish.skill-artifact" && c.skillPlacementTarget === target) {
      published.set(key, witness);
      const root =
        c.mutationIndex === undefined
          ? undefined
          : publishedPackageAt(writes, c.mutationIndex, c.unit, c.closure);
      if (root && c.nativeLinkReferent === root + "/src")
        nextNamespaces.set(namespaceKey(row, target.slice(0, target.lastIndexOf("/"))), {
          root,
          ordinal,
        });
    }
    const written = published.get(key);
    if (
      inventory(c) &&
      written?.result === row.result &&
      written.referent === c.nativeLinkReferent &&
      written.ordinal < ordinal
    )
      observed.set(key, witness);
    if (
      !c.nativeVerification ||
      !c.acceptedComparison ||
      c.freshBoundary !== "verification" ||
      c.scope === undefined
    )
      continue;
    const checked = observed.get(key),
      comparison = comparisons.get(JSON.stringify([unit, c.acceptedComparison]));
    if (
      checked?.result !== row.result ||
      checked.referent !== c.nativeLinkReferent ||
      comparison === undefined ||
      !(checked.ordinal < comparison && comparison < ordinal)
    )
      continue;
    const verification = JSON.stringify([unit, c.scope, c.nativeVerification]);
    const operands = subjects.get(verification) ?? new Set<string>();
    operands.add(target);
    if (c.nativeLinkReferent?.startsWith("<workspace>/")) operands.add(c.nativeLinkReferent);
    operands.add(target.slice(0, target.lastIndexOf("/")));
    subjects.set(verification, operands);
    if (c.mutationIndex !== undefined) {
      const installed = publishedPackageAt(writes, c.mutationIndex, c.unit, c.closure);
      if (installed && c.nativeLinkReferent === installed + "/src") {
        verifiedNamespaces.set(namespaceKey(row, target.slice(0, target.lastIndexOf("/"))), {
          root: installed,
          ordinal,
          placed: written?.ordinal ?? checked.ordinal,
          inspected: checked.ordinal,
        });
        const key = JSON.stringify([verification, c.acceptedComparison, c.mutationIndex]);
        if (!retainedLinks.has(key)) {
          retainedLinks.set(key, ordinal);
          if (written)
            restoredPackages.set(unitAt(row), {
              root: installed,
              placed: written.ordinal,
              inspected: checked.ordinal,
              verified: ordinal,
            });
        }
      }
    }
  }
  const used = new Set<string>();
  return (before: FirstWorkRow, after: FirstWorkRow, ordinal: number) => {
    const a = before.context,
      b = after.context,
      op = primitive(after),
      input = after.sources[0];
    if (
      !input ||
      before.kind !== "metadata" ||
      after.kind !== "metadata" ||
      before.sources.length !== 1 ||
      after.sources.length !== 1 ||
      before.sources[0] !== input ||
      before.input !== input ||
      after.input !== input ||
      op !== primitive(before) ||
      before.options !== after.options ||
      !a.holder ||
      !b.holder
    )
      return false;
    const earlier = before.ordinals?.filter((at) => at < ordinal).at(-1);
    if (
      (op === "stat" || op === "access") &&
      earlier !== undefined &&
      a.unit !== b.unit &&
      a.closure !== b.closure &&
      a.contentGuard !== undefined &&
      b.contentGuard === "before-list" &&
      a.port === b.port &&
      a.readExecution === b.readExecution
    ) {
      const previous = verifiedNamespaces.get(namespaceKey(before, input)),
        next = verifiedNamespaces.get(namespaceKey(after, input));
      const previousLinks = directoryVersions.get(earlier),
        currentLinks = directoryVersions.get(ordinal);
      const key = JSON.stringify([namespaceKey(after, input), op, "census"]);
      if (
        previous &&
        next &&
        previous.root !== next.root &&
        previous.placed < earlier &&
        earlier < previous.inspected &&
        previous.ordinal < next.placed &&
        next.placed < ordinal &&
        ordinal < next.inspected &&
        previousLinks === currentLinks &&
        previousLinks?.has(previous.root + "/src") &&
        currentLinks?.has(next.root + "/src") &&
        !used.has(key)
      ) {
        used.add(key);
        return true;
      }
    }
    if (
      op === "realpath" &&
      input !== undefined &&
      a.readExecution !== undefined &&
      a.readExecution === b.readExecution &&
      a.unit !== b.unit &&
      a.closure !== b.closure &&
      a.active &&
      a.nativeVerification &&
      a.acceptedComparison &&
      a.freshBoundary === "verification" &&
      a.mutationIndex !== undefined &&
      b.mutationIndex !== undefined &&
      a.mutationIndex < b.mutationIndex &&
      b.scope === undefined &&
      !b.skillPlacementTarget &&
      a.nativeStatus === "success" &&
      b.nativeStatus === "success" &&
      before.result === after.result
    ) {
      const previous = verifiedNamespaces.get(namespaceKey(before, input)),
        next = nextNamespaces.get(namespaceKey(after, input));
      const key = namespaceKey(after, input);
      if (
        previous &&
        next &&
        previous.root !== next.root &&
        previous.ordinal < ordinal &&
        ordinal < next.ordinal &&
        !used.has(key)
      ) {
        used.add(key);
        return true;
      }
    }
    if (input === "<workspace>/" && a.scope !== undefined && b.scope === undefined) {
      const previous = restoredPackages.get(unitAt(before)),
        next = restoredPackages.get(unitAt(after));
      const prior = before.ordinals?.filter((at) => at < ordinal).at(-1);
      const key = JSON.stringify([owner(after), b.mutationIndex, "materialize", input, op]);
      if (
        (op !== "stat" && op !== "access") ||
        !previous ||
        !next ||
        previous.root === next.root ||
        a.unit === b.unit ||
        a.closure === b.closure ||
        prior === undefined ||
        !(
          prior < previous.verified &&
          previous.verified < next.placed &&
          next.placed < ordinal &&
          ordinal < next.inspected
        ) ||
        a.freshBoundary !== "verification" ||
        !a.nativeVerification ||
        !a.active ||
        !a.observations ||
        a.layoutNamespace !== "confirmed" ||
        !a.namespaceProbe ||
        a.contentGuard !== "before-list" ||
        b.contentGuard !== "before-list" ||
        a.namespaceSourcePort !== a.port ||
        a.port === undefined ||
        a.port !== b.port ||
        a.version === undefined ||
        a.version !== b.version ||
        before.result !== after.result ||
        a.directoryReads === undefined ||
        a.directoryReads !== b.directoryReads ||
        a.nativeStatus !== "success" ||
        b.nativeStatus !== "success" ||
        used.has(key)
      )
        return false;
      used.add(key);
      return true;
    }
    if (
      !b.nativeVerification ||
      b.freshBoundary !== "verification" ||
      b.scope === undefined ||
      a.scope === b.scope
    )
      return false;
    const verification = JSON.stringify([owner(after), b.scope, b.nativeVerification]);
    const comparedAt = comparisons.get(JSON.stringify([owner(after), b.acceptedComparison]));
    if (
      comparedAt === undefined ||
      ordinal <= comparedAt ||
      !(before.ordinals ?? []).some((at) => at < comparedAt) ||
      (before.ordinals ?? []).some((at) => at >= comparedAt && at < ordinal)
    )
      return false;
    let check: string;
    const link = retainedLinks.get(
      JSON.stringify([verification, b.acceptedComparison, b.mutationIndex]),
    );
    if (input === "<workspace>/") {
      // The command's live inventory precedes its accepted package decision. An independent
      // verifier must confirm the root still names the containers of the retained link.
      if (
        (op !== "stat" && op !== "access") ||
        link === undefined ||
        ordinal >= link ||
        a.contentGuard !== "before-list" ||
        b.contentGuard !== "before-list" ||
        a.scope !== undefined ||
        owner(before) !== owner(after) ||
        !b.active ||
        !b.observations ||
        b.layoutNamespace !== "confirmed" ||
        !b.namespaceProbe ||
        a.port === undefined ||
        a.port !== b.port ||
        b.namespaceSourcePort !== a.port ||
        a.version === undefined ||
        a.version !== b.version ||
        a.directoryReads === undefined ||
        a.directoryReads !== b.directoryReads ||
        a.mutationIndex !== b.mutationIndex ||
        a.nativeStatus !== "success" ||
        b.nativeStatus !== "success" ||
        before.result !== after.result
      )
        return false;
      check = JSON.stringify([verification, input, op]);
    } else if (input === "<home>/.axm/workspace/axm.json") {
      // Inherited settings decide which native links are required. Another writer
      // can create the file after the accepted row is confirmed.
      if (
        op !== "stat" ||
        link === undefined ||
        ordinal >= link ||
        a.nativeStatus !== "ENOENT" ||
        b.nativeStatus !== "ENOENT" ||
        before.result !== after.result ||
        a.versionSourcePort === undefined ||
        a.versionSourcePort !== b.versionSourcePort ||
        !a.boundPort ||
        !b.boundPort ||
        a.scope === undefined ||
        a.contentGuard !== "before" ||
        b.contentGuard !== "before" ||
        b.documentUse !== "verify" ||
        a.mutationIndex === undefined ||
        b.mutationIndex === undefined ||
        a.mutationIndex >= b.mutationIndex
      )
        return false;
      check = JSON.stringify([owner(after), b.mutationIndex, input]);
    } else {
      if (
        !["realpath", "lstat", "stat", "readlink"].includes(op) ||
        !inventory(a) ||
        owner(before) !== owner(after) ||
        a.nativeStatus !== "success" ||
        b.nativeStatus !== "success" ||
        !subjects.get(verification)?.has(input)
      )
        return false;
      check = JSON.stringify([verification, input, after.operation]);
    }
    if (used.has(check)) return false;
    used.add(check);
    return true;
  };
};

/** Candidate inspection selected individual entries before publication. The
 * writer then enumerated the whole physical container, including a direct
 * link into the package whose native staging rename just completed. */
const postPublicationCensuses = (
  events: readonly NativeWorkEvent[],
  writes: Parameters<typeof publishedPackageAt>[0],
) => {
  const roots = new Map<string, { index: number; root: string }[]>();
  for (const [index, write] of writes.entries()) {
    const root = publishedPackageAt(writes, index + 1, write.unit, write.closure);
    if (!root) continue;
    const key = JSON.stringify([write.unit, write.closure]);
    const values = roots.get(key) ?? [];
    values.push({ index: index + 1, root });
    roots.set(key, values);
  }
  const key = (row: FirstWorkRow) =>
    JSON.stringify([row.context.readExecution, row.context.scope, row.context.port, row.input]);
  const directory = (input: string) => input.slice(0, input.lastIndexOf("/"));
  const censusKey = (row: FirstWorkRow) =>
    JSON.stringify([
      row.context.readExecution,
      owner(row),
      row.context.port,
      row.context.linkCensus?.id,
      directory(row.input),
    ]);
  const statuses = new Map<string, number>();
  const selected = new Set<number>();
  const enumerated = new Map<string, number>();
  for (const { row, ordinal } of events) {
    const c = row.context;
    if (
      row.kind !== "metadata" ||
      !c.holder ||
      !c.readExecution ||
      c.port === undefined ||
      c.nativeStatus !== "success" ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input
    )
      continue;
    if (
      c.active &&
      c.scope !== undefined &&
      c.candidate &&
      c.freshBoundary === "verification" &&
      !c.unit
    ) {
      if (primitive(row) === "lstat") statuses.set(key(row), ordinal);
      if (primitive(row) === "readlink" && c.nativeLinkReferent) {
        const status = statuses.get(key(row));
        if (status !== undefined && status < ordinal) selected.add(ordinal);
      }
    }
    if (
      primitive(row) !== "readlink" ||
      !c.listedNativeLink ||
      c.linkCensus?.stage !== "first" ||
      !c.nativeLinkReferent ||
      c.mutationIndex === undefined
    )
      continue;
    const installed = roots
      .get(owner(row))
      ?.find(
        (published) =>
          published.index <= (c.mutationIndex ?? 0) &&
          c.nativeLinkReferent?.startsWith(published.root + "/"),
      );
    if (installed) enumerated.set(censusKey(row), installed.index);
  }
  const used = new Set<string>();
  return (prior: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const a = prior.context,
      b = row.context,
      from = prior.ordinals?.[0];
    const changed = enumerated.get(censusKey(row));
    const subject = JSON.stringify([censusKey(row), row.input]);
    if (
      changed === undefined ||
      from === undefined ||
      !selected.has(from) ||
      prior.ordinals?.length !== 1 ||
      row.ordinals?.length !== 1 ||
      row.ordinals[0] !== ordinal ||
      used.has(subject) ||
      a.mutationIndex === undefined ||
      a.mutationIndex >= changed ||
      a.readExecution !== b.readExecution ||
      a.port === b.port ||
      !b.listedNativeLink ||
      b.linkCensus?.stage !== "first" ||
      !b.unit ||
      !b.closure ||
      b.nativeStatus !== "success" ||
      prior.input !== row.input ||
      prior.result !== row.result ||
      prior.options !== row.options ||
      primitive(row) !== "readlink" ||
      a.nativeLinkReferent !== b.nativeLinkReferent
    )
      return false;
    used.add(subject);
    return true;
  };
};

/** A first, unstamped lookup cannot vouch for a later versioned census. */
const confirmedNativeLinkCensuses = (events: readonly NativeWorkEvent[]) => {
  type Stamp = { row: FirstWorkRow; ordinal: number };
  const before = new Map<string, Stamp>();
  const brackets = new Map<string, Array<readonly [number, number]>>();
  const key = (row: FirstWorkRow, directory: string) => JSON.stringify([owner(row), directory]);
  for (const { row, ordinal } of events) {
    const c = row.context;
    if (
      row.kind !== "metadata" ||
      primitive(row) !== "stat" ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input ||
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.nativeStatus !== "success" ||
      c.directoryReads === undefined
    )
      continue;
    const k = key(row, row.input);
    if (c.contentGuard === "before-list") before.set(k, { ordinal, row });
    if (c.contentGuard !== "after-list") continue;
    const start = before.get(k);
    before.delete(k);
    if (
      !start ||
      start.row.options !== row.options ||
      start.row.result !== row.result ||
      start.row.context.directoryReads === undefined ||
      c.directoryReads !== start.row.context.directoryReads + 1
    )
      continue;
    const saved = brackets.get(k) ?? [];
    saved.push([start.ordinal, ordinal]);
    brackets.set(k, saved);
  }
  const consumed = new Set<string>();
  return (prior: FirstWorkRow, current: FirstWorkRow, ordinal: number) => {
    const a = prior.context,
      b = current.context;
    if (
      a.linkCensus?.stage !== "first" ||
      b.linkCensus?.stage !== "capture" ||
      a.linkCensus.id === b.linkCensus.id ||
      !a.listedNativeLink ||
      !b.listedNativeLink ||
      !a.holder ||
      !b.holder ||
      !a.unit ||
      !b.unit ||
      a.unit === b.unit ||
      !a.closure ||
      !b.closure ||
      a.closure === b.closure ||
      a.nativeStatus !== "success" ||
      b.nativeStatus !== "success" ||
      !a.nativeLinkReferent ||
      a.nativeLinkReferent !== b.nativeLinkReferent ||
      prior.kind !== "metadata" ||
      current.kind !== "metadata" ||
      prior.sources.length !== 1 ||
      prior.sources[0] !== prior.input ||
      current.sources.length !== 1 ||
      current.sources[0] !== current.input ||
      primitive(prior) !== "readlink" ||
      primitive(current) !== "readlink" ||
      !current.input.startsWith("<workspace>/") ||
      prior.input !== current.input ||
      prior.result !== current.result ||
      prior.ordinals?.length !== 1 ||
      current.ordinals?.length !== 1 ||
      current.ordinals[0] !== ordinal
    )
      return false;
    const initial = prior.ordinals[0];
    if (initial === undefined) return false;
    const directory = current.input.slice(0, current.input.lastIndexOf("/"));
    const confirmed = brackets.get(key(current, directory));
    const subject = JSON.stringify([b.linkCensus.id, current.input]);
    if (
      consumed.has(subject) ||
      !confirmed?.some(([from, to]) => initial < from && from < ordinal && ordinal < to)
    )
      return false;
    consumed.add(subject);
    return true;
  };
};

/** The materializer chooses each output, then inventory determines ownership after
 * every placement. Match a proved native link and its live followed status at
 * both decisions. A repeated syscall within either decision adds no evidence. */
const placedLinkSelections = (events: readonly NativeWorkEvent[]) => {
  const groups = new Map<string, { placement: NativeWorkEvent[]; inventory: NativeWorkEvent[] }>();
  const parents = new Map<string, { placement: NativeWorkEvent[]; inventory: NativeWorkEvent[] }>();
  const parentKey = (row: FirstWorkRow, path: string) =>
    JSON.stringify([row.context.unit, row.context.closure, row.context.port, path]);
  for (const event of events) {
    const { row } = event;
    const c = row.context;
    if (
      row.kind !== "metadata" ||
      !c.holder ||
      !c.unit ||
      c.unit !== c.closure ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input ||
      !row.input.startsWith("<workspace>/")
    )
      continue;
    if (primitive(row) === "realpath" && c.nativeStatus === "success") {
      const selected = c.skillPlacementTarget;
      const placement =
        selected !== undefined && selected.slice(0, selected.lastIndexOf("/")) === row.input;
      if (placement || c.owner === "axm.projection.skill-inventory") {
        const key = parentKey(row, row.input);
        const group = parents.get(key) ?? { placement: [], inventory: [] };
        (placement ? group.placement : group.inventory).push(event);
        parents.set(key, group);
      }
      continue;
    }
    if (!["lstat", "readlink", "stat"].includes(primitive(row))) continue;
    const placed = c.owner === "axm.publish.skill-artifact" && c.skillPlacementTarget === row.input;
    const chosen = c.owner === "axm.projection.select-skill-entries" && c.selectingSkillEntries;
    if (!placed && !chosen) continue;
    const key = JSON.stringify([c.unit, row.input]);
    const group = groups.get(key) ?? { placement: [], inventory: [] };
    (placed ? group.placement : group.inventory).push(event);
    groups.set(key, group);
  }
  const pairs = new Map<number, number>();
  for (const { placement, inventory } of groups.values()) {
    const [priorStatus, priorLink, priorTarget] = placement;
    const [status, link, target] = inventory;
    if (
      placement.length !== 3 ||
      inventory.length !== 3 ||
      !priorStatus ||
      !priorLink ||
      !priorTarget ||
      !status ||
      !link ||
      !target ||
      priorTarget.ordinal >= status.ordinal ||
      !status.row.context.selectedEntryIsLink ||
      !link.row.context.nativeLinkReferent?.startsWith("<workspace>/") ||
      link.row.context.nativeLinkReferent !== priorLink.row.context.nativeLinkReferent ||
      inventory.some(
        ({ row }) => row.context.selectingSkillEntries !== status.row.context.selectingSkillEntries,
      ) ||
      ![priorStatus, status].every(({ row }) => primitive(row) === "lstat") ||
      ![priorLink, link].every(({ row }) => primitive(row) === "readlink") ||
      ![priorTarget, target].every(({ row }) => primitive(row) === "stat")
    )
      continue;
    const decisions = [
      [priorStatus, status],
      [priorLink, link],
      [priorTarget, target],
    ] as const;
    if (
      !decisions.every(
        ([a, b]) =>
          a.row.count === 1 &&
          b.row.count === 1 &&
          a.row.context.nativeStatus === "success" &&
          b.row.context.nativeStatus === "success" &&
          a.row.operation === b.row.operation &&
          a.row.options === b.row.options &&
          a.row.result === b.row.result,
      )
    )
      continue;
    for (const [a, b] of decisions) pairs.set(b.ordinal, a.ordinal);
    // Placement resolves the selected link's physical parent. After placement,
    // inventory regroups all configured containers before selecting this link.
    const directory = status.row.input.slice(0, status.row.input.lastIndexOf("/"));
    const namespace = parents.get(parentKey(priorStatus.row, directory));
    const first = namespace?.placement.filter(
      ({ ordinal }) => priorStatus.ordinal < ordinal && ordinal < priorLink.ordinal,
    );
    const next = namespace?.inventory.filter(
      ({ ordinal }) => priorTarget.ordinal < ordinal && ordinal < status.ordinal,
    );
    if (
      first?.length === 1 &&
      next?.length === 1 &&
      first[0] &&
      next[0] &&
      first[0].row.result === next[0].row.result &&
      first[0].row.options === next[0].row.options
    )
      pairs.set(next[0].ordinal, first[0].ordinal);
  }
  return pairs;
};

/** Current owned links and a shared competing source have different physical checks. */
const selectedNativeSkillChecks = (events: readonly NativeWorkEvent[]) => {
  type Sample = { ordinal: number; row: FirstWorkRow };
  const parent = (file: string) => file.slice(0, file.lastIndexOf("/"));
  const key = (scope: string, target: string) => JSON.stringify([scope, target]);
  const known = new Map<string, Map<string, Set<string>>>();
  const saved = new Map<string, { stamp: string; options: string; referents: Set<string> }>();
  const opened = new Map<string, Sample>();
  const placed = new Map<string, Map<string, string>>();
  const selected = new Set<string>();
  const fileSelections = new Set<number>();
  const outsideSelections = new Map<number, string>();
  for (const { row, ordinal } of events) {
    const c = row.context;
    if (
      row.kind !== "metadata" ||
      !c.holder ||
      !c.unit ||
      !c.closure ||
      !row.input.startsWith("<workspace>/") ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input
    )
      continue;
    const scope = owner(row);
    const op = primitive(row);
    if (op === "lstat" && c.inspectedCompetingSkill && c.nativeStatus === "ENOENT") {
      const directories = known.get(scope);
      const requested = new Set(placed.get(scope)?.values());
      if (
        directories &&
        requested.size === 1 &&
        !requested.has(row.input) &&
        [...directories.values()].filter((referents) => referents.has(row.input)).length >= 2
      )
        for (const source of requested) outsideSelections.set(ordinal, source);
      continue;
    }
    if (c.nativeStatus !== "success") continue;
    if (op === "lstat" && c.selectingSkillEntries && c.selectedEntryIsLink)
      selected.add(key(c.selectingSkillEntries, row.input));
    if (op === "readlink" && c.nativeLinkReferent) {
      if (c.skillPlacementTarget === row.input) {
        const choices = placed.get(scope) ?? new Map<string, string>();
        choices.set(row.input, c.nativeLinkReferent);
        placed.set(scope, choices);
      }
      if (
        c.selectingSkillEntries &&
        selected.has(key(c.selectingSkillEntries, row.input)) &&
        placed.get(scope)?.get(row.input) === c.nativeLinkReferent
      )
        fileSelections.add(ordinal);
      if (c.linkCensus && c.listedNativeLink) {
        const directory = parent(row.input);
        const groups = known.get(scope) ?? new Map<string, Set<string>>();
        const values = groups.get(directory) ?? new Set<string>();
        values.add(c.nativeLinkReferent);
        groups.set(directory, values);
        known.set(scope, groups);
      }
    }
    if (op !== "stat" || c.directoryReads === undefined || !c.contentGuard) continue;
    const directory = row.input,
      witness = key(scope, directory);
    if (c.contentGuard === "before-list") {
      opened.set(witness, { row, ordinal });
      const previous = saved.get(directory);
      const groups = known.get(scope) ?? new Map<string, Set<string>>();
      groups.set(
        directory,
        previous?.stamp === row.result && previous.options === row.options
          ? new Set(previous.referents)
          : new Set(),
      );
      known.set(scope, groups);
    } else if (c.contentGuard === "after-list") {
      const before = opened.get(witness);
      opened.delete(witness);
      saved.delete(directory);
      const values = known.get(scope)?.get(directory);
      if (
        before &&
        before.row.options === row.options &&
        before.row.result === row.result &&
        before.row.context.directoryReads !== undefined &&
        c.directoryReads === before.row.context.directoryReads + 1 &&
        values?.size
      )
        saved.set(directory, {
          stamp: row.result,
          options: row.options,
          referents: new Set(values),
        });
    }
  }
  const placedLinks = placedLinkSelections(events);
  const used = new Set<number>();
  return (prior: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const start = prior.ordinals?.length === 1 ? prior.ordinals[0] : undefined;
    if (
      start === undefined ||
      start >= ordinal ||
      used.has(ordinal) ||
      row.ordinals?.length !== 1 ||
      row.ordinals[0] !== ordinal ||
      prior.input !== row.input ||
      prior.operation !== row.operation ||
      prior.result !== row.result
    )
      return undefined;
    if (placedLinks.get(ordinal) === start) {
      used.add(ordinal);
      return primitive(row) === "realpath"
        ? "regrouped-the-live-native-container-before-inspecting-its-placed-link"
        : "reopened-the-placed-native-link-for-current-ownership-inspection";
    }
    if (
      outsideSelections.has(start) &&
      outsideSelections.has(ordinal) &&
      outsideSelections.get(start) !== outsideSelections.get(ordinal) &&
      prior.context.unit !== row.context.unit &&
      prior.context.closure !== row.context.closure
    ) {
      used.add(ordinal);
      return "inspected-the-shared-competing-native-source-for-a-different-materialized-skill";
    }
    if (
      fileSelections.has(ordinal) &&
      prior.sources.length === 1 &&
      prior.sources[0] === prior.input &&
      prior.context.linkCensus &&
      prior.context.listedNativeLink &&
      prior.context.nativeStatus === "success" &&
      prior.context.nativeLinkReferent === row.context.nativeLinkReferent &&
      owner(prior) === owner(row)
    ) {
      used.add(ordinal);
      return "rechecked-the-selected-native-symlink-after-its-directory-entry-was-enumerated";
    }
    return undefined;
  };
};

export const nativeSkillWorkEvidence = (
  events: readonly NativeWorkEvent[],
  writes: Parameters<typeof publishedPackageAt>[0],
) => ({
  closure: verifiedSkillLinks(events, writes),
  census: confirmedNativeLinkCensuses(events),
  firstCensus: postPublicationCensuses(events, writes),
  selection: selectedNativeSkillChecks(events),
});
