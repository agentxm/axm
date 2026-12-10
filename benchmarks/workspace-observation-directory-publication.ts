import type { FirstWorkRow } from "./workspace-observation-first-work.js";
import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";

/** Observe one exclusive mkdir's native inode, independent readback and empty listing. */
export const observeDirectoryPublications = (mark?: () => number) => {
  const identified = new Map<string, string>();
  const recorded = new Map<string, string>();
  const empty = new Map<string, number | undefined>();
  const journaled = new Map<string, { inode: string; creation: string }>();
  const verified = new Map<string, string>();
  const physical = (c: FirstWorkContext, entry: string) =>
    JSON.stringify([entry, c.port, c.unit, c.closure, c.transaction, c.mutationIndex]);
  const key = (c: FirstWorkContext) =>
    JSON.stringify([
      c.directoryCreation,
      c.directoryEntry,
      c.port,
      c.transaction,
      c.unit,
      c.closure,
      c.version === undefined ? ["sequence", c.mutationIndex] : ["directory version", c.version],
    ]);
  const observe = (
    c: FirstWorkContext,
    operation: string,
    path: string,
    value: unknown,
    error: unknown,
  ) => {
    if (
      !c.holder ||
      !(
        (c.directoryCreation && c.directoryEntry === path) ||
        c.directoryVerification?.entry === path
      ) ||
      c.port === undefined
    )
      return;
    const id = key(c);
    if (
      operation === "lstat" &&
      (c.directoryStage === "created" || c.directoryStage === "recorded" || c.directoryVerification)
    ) {
      if (error != null || !value || typeof value !== "object") return;
      const directory = Reflect.get(value, "isDirectory");
      if (typeof directory !== "function" || !Reflect.apply(directory, value, [])) return;
      const fields = ["dev", "ino", "birthtimeMs", "mode"].map((field) =>
        Reflect.get(value, field),
      );
      if (!fields.every((field) => typeof field === "number" || typeof field === "bigint")) return;
      const inode = fields.map(String).join(":");
      if (c.directoryVerification?.entry === path) {
        const source = journaled.get(physical(c, path));
        if (source?.inode === inode) verified.set(c.directoryVerification.id, source.creation);
      } else if (c.directoryStage === "created") identified.set(id, inode);
      else if (identified.get(id) === inode) recorded.set(id, inode);
    } else if (
      c.directoryStage === "recorded" &&
      operation === "readdir" &&
      error == null &&
      Array.isArray(value) &&
      value.length === 0
    ) {
      const inode = recorded.get(id);
      if (inode !== undefined && c.directoryCreation) {
        empty.set(id, mark?.());
        journaled.set(physical(c, path), { inode, creation: c.directoryCreation });
      }
    }
  };
  return {
    observe,
    verified: (c: FirstWorkContext) =>
      c.directoryVerification && verified.get(c.directoryVerification.id),
    recordedAt: (c: FirstWorkContext) => empty.get(key(c)),
    confirmed: (c: FirstWorkContext) => c.directoryStage === "recorded" && empty.has(key(c)),
  };
};

export interface DirectoryWork {
  readonly ordinals?: readonly number[] | undefined;
  readonly operation: string;
  readonly sources: ReadonlyArray<string>;
  readonly context: FirstWorkContext;
}

interface DirectoryMutation {
  readonly operation: string;
  readonly targets: ReadonlyArray<string>;
  readonly directoryCreation?: string | undefined;
  readonly lockTransition?: string | undefined;
  readonly transaction?: number | undefined;
  readonly closure?: string | undefined;
  readonly unit?: string | undefined;
}

/** A missing child and its parent are separate decisions. Before the exclusive
 * mkdir, a live no-follow inspection of the parent separates the two physical
 * spellings. Keeping the first spelling cannot detect a moved ancestor. */
export const confirmedCreationParents = (
  events: ReadonlyArray<{ row: FirstWorkRow; ordinal: number }>,
  writes: ReadonlyArray<DirectoryMutation>,
) => {
  const groups = new Map<string, Array<{ row: FirstWorkRow; ordinal: number }>>();
  for (const event of events) {
    const { row } = event,
      c = row.context;
    const id = c.directoryCreation,
      index = c.mutationIndex;
    if (
      !id ||
      index === undefined ||
      c.port === undefined ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      row.input !== row.sources[0] ||
      !c.directoryEntry ||
      (c.directoryStage !== "admit" && c.directoryStage !== "created")
    )
      continue;
    const created = c.directoryStage === "created";
    const write = writes[created ? index - 1 : index];
    if (
      write?.operation !== "mkdir" ||
      write.targets.length !== 1 ||
      write.targets[0] !== c.directoryEntry ||
      write.directoryCreation !== id ||
      c.unit !== write.unit ||
      c.closure !== write.closure ||
      c.transaction !== write.transaction ||
      (c.holder
        ? !c.unit || !c.closure
        : !c.lockTransition || c.lockTransition !== write.lockTransition)
    )
      continue;
    const key = JSON.stringify([id, c.port, c.holder]);
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }
  const confirmed = new Map<number, FirstWorkRow>();
  for (const group of groups.values()) {
    const entry = group[0]?.row.context.directoryEntry;
    if (!entry) continue;
    const child = group.filter(({ row }) => row.input === entry && row.operation === "lstat");
    const missing = child.filter(
      ({ row }) => row.context.directoryStage === "admit" && row.context.nativeStatus === "ENOENT",
    );
    const captured = child.find(
      ({ row }) =>
        row.context.directoryStage === "created" && row.context.nativeStatus === "success",
    );
    if (missing.length !== 1 || !missing[0] || !captured) continue;
    const parent = (name: string) => {
      const prefix = name.endsWith("/") ? name : name + "/";
      return entry.startsWith(prefix) && !entry.slice(prefix.length).includes("/");
    };
    const route = group.filter(
      ({ row }) =>
        row.context.directoryStage === "admit" &&
        row.context.nativeStatus === "success" &&
        parent(row.input),
    );
    const spellings = route.filter(({ row }) => row.operation === "promises.realpath");
    const identities = route.filter(({ row }) => row.operation === "lstat");
    const [first, last] = spellings,
      [identity] = identities;
    if (
      spellings.length === 2 &&
      identities.length === 1 &&
      first &&
      last &&
      identity &&
      first.row.input === identity.row.input &&
      first.row.input === last.row.input &&
      first.row.options === last.row.options &&
      first.row.result === last.row.result &&
      missing[0].ordinal < first.ordinal &&
      first.ordinal < identity.ordinal &&
      identity.ordinal < last.ordinal &&
      last.ordinal < captured.ordinal
    )
      confirmed.set(last.ordinal, first.row);
  }
  return confirmed;
};

/** The canonical package selected by one completed native staging rename. */
export const publishedPackageAt = (
  writes: ReadonlyArray<DirectoryMutation>,
  sequence: number,
  unit: string | undefined,
  closure: string | undefined,
): string | undefined => {
  const write = writes[sequence - 1];
  if (
    !unit ||
    !closure ||
    write?.operation !== "rename" ||
    write.unit !== unit ||
    write.closure !== closure ||
    write.targets.length !== 2
  )
    return undefined;
  const [staged, installed] = write.targets;
  return installed && staged === installed + ".axm-staging" ? installed : undefined;
};

/** Join a journal listing to its granted entry, actual mkdir and independently matched empty inode. */
export const confirmedDirectoryListings = (
  work: ReadonlyArray<DirectoryWork>,
  mutations: ReadonlyArray<DirectoryMutation>,
) => {
  const claims = new Map<string, { claim: FirstWorkContext; absentAt?: number | undefined }>();
  const empty = new Map<string, FirstWorkContext>();
  for (const row of work) {
    const c = row.context;
    if (!c.directoryCreation || !c.holder || c.port === undefined || c.transaction === undefined)
      continue;
    if (
      c.claimStage === "admit" &&
      c.claimRelation === "entry" &&
      c.claimAcquired &&
      c.claimOperation &&
      c.directoryClaimTarget &&
      c.claimGrant?.entry === c.directoryClaimTarget
    ) {
      const current = claims.get(c.directoryCreation);
      const ordinal = row.ordinals?.[0];
      const absent =
        row.operation.replace(/^promises\./u, "") === "lstat" &&
        row.sources.length === 1 &&
        row.sources[0] === c.directoryClaimTarget &&
        c.nativeStatus === "ENOENT" &&
        ordinal !== undefined &&
        c.claimGrant.published < ordinal;
      if (!current || (absent && current.absentAt === undefined)) {
        claims.set(c.directoryCreation, { claim: c, absentAt: absent ? ordinal : undefined });
      }
    }
    if (
      c.emptyDirectoryPublication &&
      c.directoryStage === "recorded" &&
      c.nativeStatus === "success" &&
      c.directoryEntry &&
      row.sources.length === 1 &&
      row.sources[0] === c.directoryEntry &&
      row.operation.replace(/^promises\./u, "") === "lstat"
    )
      empty.set(c.directoryCreation, c);
  }
  const within = (entry: string, root: string) =>
    entry === root || entry.startsWith(root.endsWith("/") ? root : root + "/");
  const publications = new Map(
    mutations.flatMap((m, index) =>
      m.operation === "mkdir" && m.directoryCreation ? [[m.directoryCreation, index] as const] : [],
    ),
  );
  return (
    id: string,
    target: string,
    sequence: number,
    unit?: string,
    closure?: string,
    targetVersion?: number,
  ) => {
    const index = publications.get(id);
    if (index === undefined || sequence > mutations.length || sequence <= index) return undefined;
    const selected = claims.get(id),
      claim = selected?.claim,
      listing = empty.get(id),
      created = mutations[index];
    // Other tasks may publish siblings while this directory is being journaled.
    // The probe tracks mutations of the directory and ancestor replacements separately.
    const sameEntry =
      index + 1 === sequence ||
      (targetVersion !== undefined &&
        listing?.version === targetVersion &&
        mutations
          .slice(index + 1, sequence)
          .every((write) => write.targets.every((p) => !within(p, target) && !within(target, p))));
    return claim !== undefined &&
      listing !== undefined &&
      created?.operation === "mkdir" &&
      created.directoryCreation === id &&
      created.targets.length === 1 &&
      created.targets[0] === target &&
      claim.directoryClaimTarget === target &&
      listing.directoryEntry === target &&
      claim.port === listing.port &&
      claim.transaction === listing.transaction &&
      listing.transaction === created.transaction &&
      claim.unit === unit &&
      listing.unit === unit &&
      created.unit === unit &&
      claim.closure === closure &&
      listing.closure === closure &&
      created.closure === closure &&
      claim.mutationIndex !== undefined &&
      claim.mutationIndex <= index &&
      listing.mutationIndex !== undefined &&
      index < listing.mutationIndex &&
      listing.mutationIndex <= sequence &&
      sameEntry
      ? { claim, absentAt: selected?.absentAt, recordedAt: listing.directoryJournaledAt }
      : undefined;
  };
};

/** A newly created physical parent was verified before a distinct child was nominated
 * for a native lease. The table must subsequently grant that exact child, on the same
 * transaction and port. Only the first lookup of each operand/primitive earns credit. */
export const grantedChildSelections = (
  rows: readonly FirstWorkRow[],
  journaled: ReturnType<typeof confirmedDirectoryListings>,
) => {
  const admissions = new Map<string, FirstWorkRow>();
  const creations = new Map<string, FirstWorkRow>();
  const absent = new Map<string, number>();
  for (const row of rows) {
    const c = row.context,
      grant = c.claimGrant;
    if (
      c.directoryCreation &&
      !c.claimStage &&
      !c.directoryStage &&
      c.directoryEntry &&
      row.operation === "lstat" &&
      row.input === c.directoryEntry &&
      c.nativeStatus === "ENOENT"
    ) {
      const at = row.ordinals?.[0];
      if (at !== undefined && !absent.has(c.directoryCreation)) absent.set(c.directoryCreation, at);
    }
    if (
      grant &&
      c.claimOperation &&
      c.claimAcquired &&
      c.claimRelation === "entry" &&
      c.claimStage === "admit" &&
      row.kind === "metadata" &&
      row.operation === "lstat" &&
      row.sources.length === 1 &&
      row.sources[0] === grant.entry &&
      (row.ordinals?.[0] ?? -1) > grant.published
    ) {
      admissions.set(c.claimOperation, row);
      if (c.directoryCreation && c.directoryClaimTarget === grant.entry)
        creations.set(c.directoryCreation, row);
    }
  }
  const consumed = new Set<string>();
  return (prior: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const a = prior.context,
      b = row.context,
      parent = a.directoryVerification?.entry ?? a.directoryEntry;
    const creation = a.verifiedDirectoryCreation ?? a.directoryCreation;
    const scheduled = !b.claimStage && !b.directoryStage && b.directoryCreation;
    if (
      scheduled
        ? a.directoryStage !== "created" && a.directoryStage !== "recorded"
        : !a.directoryVerification || !a.verifiedDirectoryCreation
    )
      return false;
    const granted = scheduled
      ? creations.get(scheduled)
      : b.claimOperation && admissions.get(b.claimOperation);
    if (
      !granted ||
      !parent ||
      !creation ||
      !a.holder ||
      !b.holder ||
      a.port === undefined ||
      a.port !== b.port ||
      b.port !== granted.context.port ||
      a.transaction === undefined ||
      a.transaction !== b.transaction ||
      b.transaction !== granted.context.transaction ||
      a.unit !== b.unit ||
      b.unit !== granted.context.unit ||
      a.closure !== b.closure ||
      b.closure !== granted.context.closure ||
      a.mutationIndex === undefined ||
      a.mutationIndex !== b.mutationIndex ||
      (!scheduled &&
        (b.claimStage !== "select" ||
          !b.snapshotEntry ||
          !b.claimAcquired ||
          !b.snapshot ||
          b.snapshot !== granted.context.snapshot)) ||
      row.kind !== "metadata" ||
      prior.kind !== "metadata" ||
      row.input !== prior.input ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input ||
      row.options !== prior.options ||
      row.operation !== prior.operation ||
      row.result !== prior.result ||
      !["stat", "lstat", "realpath", "readlink", "access"].includes(
        row.operation.replace(/^promises\./u, "").replace(/Sync$/u, ""),
      )
    )
      return false;
    const grant = granted.context.claimGrant;
    const child = scheduled ? b.directoryEntry : b.snapshotEntry;
    if (!child) return false;
    const receipt = journaled(creation, parent, a.mutationIndex, a.unit, a.closure);
    if (!receipt) return false;
    if (scheduled) {
      const nomination = absent.get(scheduled);
      const priorAt = prior.ordinals?.filter((at) => at < ordinal).at(-1);
      if (
        nomination === undefined ||
        !grant ||
        receipt.recordedAt === undefined ||
        priorAt === undefined ||
        priorAt >= receipt.recordedAt ||
        receipt.recordedAt >= nomination ||
        nomination > ordinal ||
        ordinal >= grant.read ||
        child.slice(0, child.lastIndexOf("/")) !== parent ||
        !b.directoryCreation ||
        !journaled(b.directoryCreation, child, a.mutationIndex + 1, b.unit, b.closure)
      )
        return false;
    }
    const subject =
      (scheduled || b.claimRelation === "marker") && /\/(?:axm\.json|\.axm)$/u.test(row.input)
        ? row.input.slice(0, row.input.lastIndexOf("/"))
        : scheduled || b.claimRelation === "ancestor"
          ? row.input
          : undefined;
    if (
      !grant ||
      grant.entry !== child ||
      !child.startsWith(parent + "/") ||
      !(ordinal < grant.read && grant.read < grant.published) ||
      !subject ||
      !(parent === subject || parent.startsWith(subject.endsWith("/") ? subject : subject + "/"))
    )
      return false;
    const key = JSON.stringify([
      b.transaction,
      grant.published,
      child,
      row.input,
      row.operation.replace(/^promises\./u, "").replace(/Sync$/u, ""),
      row.options,
    ]);
    if (consumed.has(key)) return false;
    consumed.add(key);
    return true;
  };
};

/** The journal reads its published package. A sibling write and an earned
 * directory receipt independently resolve named routes after that read.
 * Join the native leaf observations to the actual mkdir and staged renames. */
export const publishedParentAdmissions = (
  events: readonly { readonly row: FirstWorkRow; readonly ordinal: number }[],
  writes: readonly DirectoryMutation[],
) => {
  const key = (row: FirstWorkRow, target: string) =>
    JSON.stringify([row.context.port, row.context.unit, row.context.closure, target]);
  const owned = (write: DirectoryMutation | undefined, row: FirstWorkRow) =>
    write !== undefined && write.unit === row.context.unit && write.closure === row.context.closure;
  const parentOf = (entry: string) => entry.slice(0, entry.lastIndexOf("/"));
  const publications = new Map<number, { parent: FirstWorkRow; leaf: FirstWorkRow }>();
  const created = new Map<string, number>();
  const proven = new Map<number, { prior: FirstWorkRow; cause: string }>();
  const used = new Set<string>();
  for (const [index, { row, ordinal }] of events.entries()) {
    const c = row.context;
    if (
      !c.holder ||
      !c.unit ||
      !c.closure ||
      c.port === undefined ||
      c.mutationIndex === undefined ||
      c.nativeStatus !== "success" ||
      row.kind !== "metadata" ||
      row.sources.length !== 1 ||
      row.sources[0] !== row.input
    )
      continue;
    const sequence = c.mutationIndex;
    const previous = events[index - 1]?.row;
    if (!previous || previous.context.port !== c.port) continue;
    const pair =
      previous.context.unit === c.unit &&
      previous.context.closure === c.closure &&
      previous.context.mutationIndex === sequence;
    const root = publishedPackageAt(writes, sequence, c.unit, c.closure);
    if (
      row.operation === "lstat" &&
      c.emptyDirectoryPublication &&
      c.directoryEntry === row.input &&
      c.directoryJournaledAt !== undefined &&
      owned(writes[sequence - 1], row) &&
      writes[sequence - 1]?.operation === "mkdir" &&
      writes[sequence - 1]?.targets[0] === row.input
    )
      created.set(key(row, row.input), c.directoryJournaledAt);
    if (
      pair &&
      root === row.input &&
      row.operation === "lstat" &&
      previous.operation === "promises.realpath" &&
      previous.context.nativeStatus === "success" &&
      previous.input === parentOf(root) &&
      c.owner === "axm.publish.directory-readback" &&
      previous.context.owner === c.owner
    ) {
      publications.set(sequence, { parent: previous, leaf: row });
      continue;
    }
    const publication = publications.get(sequence);
    if (!pair || !publication || publication.parent.context.port !== c.port) continue;
    const sibling = writes[sequence]?.targets[0];
    if (
      sibling &&
      owned(writes[sequence], row) &&
      writes[sequence]?.operation === "mkdir" &&
      previous.operation === "lstat" &&
      previous.context.nativeStatus === "ENOENT" &&
      sibling === previous.input + ".axm-staging" &&
      row.operation === "promises.realpath" &&
      row.input === parentOf(previous.input)
    ) {
      const decision = key(row, sibling);
      if (
        publication.leaf.input !== previous.input &&
        publication.leaf.context.unit !== c.unit &&
        publication.leaf.context.closure !== c.closure &&
        publication.parent.input === row.input &&
        !used.has(decision)
      ) {
        used.add(decision);
        proven.set(ordinal, {
          prior: publication.parent,
          cause: "admitted-a-new-absent-sibling-before-creating-its-staging-directory",
        });
      }
    }
    if (!root) continue;
    const parent = parentOf(root);
    const recorded = created.get(key(row, parent));
    const staged = writes[sequence];
    const saved = writes[sequence + 1];
    if (
      recorded === undefined ||
      recorded >= ordinal ||
      !owned(staged, row) ||
      !owned(saved, row) ||
      staged?.operation !== "writeFile" ||
      saved?.operation !== "rename" ||
      staged.targets[0] !== saved.targets[0] ||
      saved.targets[1] !== "<workspace>/.axm/projection-containers.json"
    )
      continue;
    const prior =
      row.operation === "lstat" &&
      row.input === root &&
      events[index + 1]?.row.operation === "promises.realpath" &&
      events[index + 1]?.row.input === root
        ? publication.leaf
        : row.operation === "promises.realpath" &&
            row.input === parent &&
            previous.operation === "lstat" &&
            previous.input === parent &&
            previous.context.nativeStatus === "success"
          ? publication.parent
          : undefined;
    const decision = key(row, JSON.stringify([row.operation, row.input]));
    if (prior && !used.has(decision)) {
      used.add(decision);
      proven.set(ordinal, {
        prior,
        cause:
          "verified-the-published-entry-and-its-created-parent-before-recording-directory-ownership",
      });
    }
  }
  return (previous: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const match = proven.get(ordinal);
    if (
      match?.prior !== previous ||
      previous.result !== row.result ||
      previous.options !== row.options
    )
      return undefined;
    return match.cause;
  };
};
