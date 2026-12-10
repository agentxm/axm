import * as Schema from "effect/Schema";
import * as path from "node:path";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";
import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";

const parse = JSON.parse;
const isTableContents = Schema.is(
  Schema.Array(
    Schema.Struct({
      token: Schema.String,
      owner: Schema.String,
      targets: Schema.Array(Schema.String),
    }),
  ),
);
const decode = (raw: unknown): unknown => {
  const text =
    typeof raw === "string"
      ? raw
      : raw instanceof Uint8Array
        ? new TextDecoder().decode(raw)
        : undefined;
  if (text === undefined) return undefined;
  try {
    return parse(text);
  } catch {
    return undefined;
  }
};
const holder = Schema.is(
  Schema.Struct({
    command: Schema.Literal("physical-boundary-claims"),
    pid: Schema.Int,
    candidateId: Schema.String,
    token: Schema.String,
  }),
);
const records = (raw: unknown) => {
  const decoded = decode(raw);
  if (!isTableContents(decoded)) return undefined;
  const owners = new Map<string, { owner: string; targets: Set<string> }>();
  for (const value of decoded) {
    if (owners.has(value.token)) return undefined;
    owners.set(value.token, { owner: value.owner, targets: new Set(value.targets) });
  }
  return owners;
};

/** The native table changed from excluding to including this operand under the same
 * lease. A previously held claim, an unsuccessful rename, and a different lease grant no evidence. */
export const observeNativeClaimGrants = (mark: () => number) => {
  const reads = new Map<
    string,
    { table: string; rows: NonNullable<ReturnType<typeof records>>; ordinal: number }
  >();
  const grants = new Map<string, NonNullable<FirstWorkContext["claimGrant"]>>();
  const held = new Map<string, NonNullable<FirstWorkContext["claimHold"]>>();
  const isTable = (file: string) =>
    file.endsWith(path.sep + path.join(".axm-runtime", "physical-boundaries", "active.json"));
  return {
    isTable,
    read: (claim: string, table: string, bytes: unknown) => {
      const rows = records(bytes);
      if (rows && isTable(table)) reads.set(claim, { table, rows, ordinal: mark() });
    },
    confirm: (
      claim: string,
      target: string,
      entry: string,
      owner: string,
      pid: number,
      readHolder: (file: string) => unknown,
    ) => {
      const prior = reads.get(claim);
      if (!prior) return;
      const candidates = [...prior.rows].filter(
        ([, row]) => row.owner === owner && row.targets.has(target),
      );
      if (candidates.length !== 1) return;
      const token = candidates[0]?.[0];
      if (!token || !/^[\da-f-]{36}$/u.test(token)) return;
      const namespace = path.dirname(prior.table);
      const receipt = (directory: string) =>
        decode(
          readHolder(
            path.join(namespace, directory, "tmp", "workspace-transition.lock", "holder.json"),
          ),
        );
      const admission = receipt("admission"),
        lease = receipt(path.join("leases", token));
      if (
        holder(admission) &&
        holder(lease) &&
        admission.candidateId === token &&
        lease.candidateId === token &&
        admission.pid === pid &&
        lease.pid === pid &&
        admission.token.length > 0 &&
        lease.token.length > 0 &&
        admission.token !== lease.token
      )
        held.set(claim, { entry, read: prior.ordinal });
    },
    hold: (claim: string) => held.get(claim),
    published: (
      claim: string,
      from: string,
      to: string,
      bytes: unknown,
      target: string,
      entry: string,
    ) => {
      const prior = reads.get(claim);
      reads.delete(claim);
      if (!prior || prior.table !== to || path.dirname(from) !== path.dirname(to)) return;
      const token = /^([\da-f-]{36})\.tmp$/u.exec(path.basename(from))?.[1];
      if (!token) return;
      const before = prior.rows.get(token),
        after = records(bytes)?.get(token);
      if (
        before &&
        after &&
        before.owner === after.owner &&
        !before.targets.has(target) &&
        after.targets.has(target)
      )
        grants.set(claim, { entry, read: prior.ordinal, published: mark() });
    },
    grant: (claim: string) => grants.get(claim),
  };
};

export const claimedLookup = (
  row: FirstWorkRow,
  entry: string,
  stage: "select" | "admit" = "admit",
) => {
  const c = row.context,
    source = row.sources[0];
  if (
    row.kind !== "metadata" ||
    !c.holder ||
    !c.claimAcquired ||
    c.claimStage !== stage ||
    !c.claimOperation ||
    c.transaction === undefined ||
    row.sources.length !== 1 ||
    !source ||
    !["lstat", "stat", "access", "readlink", "realpath"].includes(
      row.operation.replace(/^promises\./u, "").replace(/Sync$/u, ""),
    )
  )
    return false;
  if (c.claimRelation === "entry") return source === entry;
  const parent =
    c.claimRelation === "ancestor"
      ? source
      : c.claimRelation === "marker" && /\/(axm\.json|\.axm)$/u.test(source)
        ? source.slice(0, source.lastIndexOf("/"))
        : undefined;
  return parent !== undefined && entry.startsWith(parent.endsWith("/") ? parent : parent + "/");
};

/** Only the first check of a selected route after its independently recorded grant can receive credit. */
export const newClaimRequiredLookup = (
  previous: number | undefined,
  row: FirstWorkRow,
  ordinal: number,
) => {
  const grant = row.context.claimGrant;
  return (
    previous !== undefined &&
    grant !== undefined &&
    previous < grant.read &&
    grant.read < grant.published &&
    grant.published < ordinal &&
    claimedLookup(row, grant.entry)
  );
};

/** Observe the route that nominated a new physical lease and the matching check
 * after the lease was published. Require a real workspace directory-entry mutation
 * to that exact target in the same closure, not merely a downstream invocation. */
export const nominatedMutationRoutes = (
  events: readonly { readonly row: FirstWorkRow; readonly ordinal: number }[],
  mutations: readonly {
    readonly operation: string;
    readonly targets: readonly string[];
    readonly changedDirectories?: readonly string[] | undefined;
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
  }[],
) => {
  const writeKey = (unit: string, closure: string, entry: string) =>
    JSON.stringify([unit, closure, entry]);
  const writes = new Map<string, number[]>();
  const swapPartners = new Map<string, string>();
  for (const [index, mutation] of mutations.entries()) {
    if (
      !mutation.unit ||
      !mutation.closure ||
      !["mkdir", "symlink", "rename", "unlink", "rmdir"].includes(mutation.operation)
    )
      continue;
    for (const target of mutation.targets) {
      const directory = target.slice(0, target.lastIndexOf("/"));
      if (
        !mutation.changedDirectories?.some((changed) => changed.replace(/\/$/u, "") === directory)
      )
        continue;
      const key = writeKey(mutation.unit, mutation.closure, target);
      if (mutation.operation === "rename") {
        const peer = mutation.targets.find(
          (other) => other !== target && other.slice(0, other.lastIndexOf("/")) === directory,
        );
        if (peer) swapPartners.set(key, peer);
      }
      const indices = writes.get(key) ?? [];
      indices.push(index);
      writes.set(key, indices);
    }
  }
  const nominations = new Map<string, { readonly ordinal: number; readonly separate: boolean }>();
  const credited = new Set<number>();
  const publicationClaims = new Map<string, { claims: Set<string>; nominations: Set<number> }>();
  const previousInputs = new Map<
    string,
    { readonly row: FirstWorkRow; readonly ordinal: number }
  >();
  const leaves = new Map<string, number[]>();
  const leafKey = (c: FirstWorkContext, entry: string) =>
    JSON.stringify([c.unit, c.closure, c.port, c.holder, c.mutationIndex, entry]);
  const under = (root: string, file: string) => file === root || file.startsWith(root + "/");
  for (const event of events) {
    const { row, ordinal } = event,
      c = row.context,
      target = c.snapshotEntry;
    const input = JSON.stringify([row.kind, row.operation, row.input, row.options]);
    const previous = previousInputs.get(input);
    previousInputs.set(input, event);
    const leaf = row.sources[0];
    if (row.kind === "metadata" && row.operation === "lstat" && row.sources.length === 1 && leaf) {
      const captured = leafKey(c, leaf),
        orders = leaves.get(captured) ?? [];
      orders.push(ordinal);
      leaves.set(captured, orders);
    }
    if (
      !target ||
      !c.unit ||
      !c.closure ||
      !c.snapshot ||
      !c.claimOperation ||
      !c.claimSubject ||
      c.port === undefined ||
      c.mutationIndex === undefined ||
      c.transaction === undefined
    )
      continue;
    const since = c.mutationIndex;
    const write = writes.get(writeKey(c.unit, c.closure, target))?.find((index) => index >= since);
    if (write === undefined) continue;
    const key = JSON.stringify([
      c.claimOperation,
      c.claimSubject,
      c.transaction,
      c.snapshot,
      c.unit,
      c.closure,
      c.port,
      c.mutationIndex,
      c.claimRelation,
      row.operation,
      row.sources,
      row.input,
      row.options,
      row.result,
    ]);
    if (claimedLookup(row, target, "select")) {
      let separate = true;
      if (previous) {
        const old = previous.row.context;
        const oldTarget =
          old.snapshotEntry ??
          old.fileClaimTarget ??
          old.selectedFile ??
          old.claimGrant?.entry ??
          old.claimHold?.entry;
        const peer = swapPartners.get(writeKey(c.unit, c.closure, target));
        const atPrevious = (file: string) =>
          leaves
            .get(leafKey(old, file))
            ?.filter((at) => at <= previous.ordinal)
            .at(-1) ?? -1;
        // A live grant cannot explain a duplicate nomination that was already available.
        // For the two ends of a physical swap, distinguish the other entry actually
        // inspected before this query, or work that changed one tree between the reads.
        separate =
          c.unit !== old.unit ||
          c.closure !== old.closure ||
          c.holder !== old.holder ||
          (oldTarget !== undefined && oldTarget !== target) ||
          (peer !== undefined && atPrevious(peer) > atPrevious(target)) ||
          (old.mutationIndex !== undefined &&
            mutations
              .slice(old.mutationIndex, since)
              .some((change) =>
                change.targets.some(
                  (file) =>
                    under(file, target) ||
                    under(target, file) ||
                    (peer !== undefined && under(peer, file)),
                ),
              ));
      }
      if (!nominations.has(key)) nominations.set(key, { ordinal, separate });
      continue;
    }
    const select = nominations.get(key),
      grant = c.claimGrant;
    if (
      !select ||
      !grant ||
      !claimedLookup(row, target) ||
      grant.entry !== target ||
      !(select.ordinal < grant.read && grant.read < grant.published && grant.published < ordinal)
    )
      continue;
    const publication = JSON.stringify([write, target]);
    const use = publicationClaims.get(publication) ?? {
      claims: new Set<string>(),
      nominations: new Set<number>(),
    };
    use.claims.add(c.claimOperation);
    if (select.separate) use.nominations.add(select.ordinal);
    publicationClaims.set(publication, use);
  }
  for (const { claims, nominations } of publicationClaims.values()) {
    if (claims.size !== 1) continue;
    for (const ordinal of nominations) credited.add(ordinal);
  }
  return credited;
};

/** A closure copied an ordinary file to the private journal, physically reacquired its
 * exact lease, inspected the leaf without following it, and then published that file.
 * A second check before the same write, another closure's backup, or a neighboring
 * publication cannot stand in for an independent rollback decision. */
export const journaledFileRechecks = (
  events: readonly { readonly row: FirstWorkRow; readonly ordinal: number }[],
  mutations: readonly {
    readonly operation: string;
    readonly targets: readonly string[];
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
  }[],
) => {
  const owner = (
    c: { readonly unit?: string | undefined; readonly closure?: string | undefined },
    entry: string,
  ) => JSON.stringify([c.unit, c.closure, entry]);
  const commits = new Map<string, number[]>();
  for (const [index, change] of mutations.entries()) {
    const [temp, entry] = change.targets;
    if (
      change.operation !== "rename" ||
      !temp ||
      !entry ||
      !temp.startsWith(entry + ".tmp.") ||
      !change.unit ||
      !change.closure
    )
      continue;
    const key = owner(change, entry);
    const writes = commits.get(key) ?? [];
    writes.push(index);
    commits.set(key, writes);
  }
  const backups = new Map<string, { copy: number; snapshot: string }>();
  const held = new Map<string, { row: FirstWorkRow; ordinal: number }>();
  const alreadyChecked = new Set<number>();
  const checked = new Map<string, FirstWorkRow>();
  for (const event of events) {
    const { row, ordinal } = event;
    const c = row.context,
      entry = row.sources[0];
    if (
      row.kind !== "metadata" ||
      row.operation !== "lstat" ||
      !entry ||
      row.sources.length !== 1 ||
      !c.unit ||
      !c.closure ||
      !c.holder ||
      !c.snapshot ||
      !c.snapshotClaim ||
      c.snapshotEntry !== entry ||
      c.entryKind !== "file" ||
      c.nativeStatus !== "success" ||
      c.port === undefined
    )
      continue;
    const scope = owner(c, entry),
      bound = JSON.stringify([scope, c.port]);
    if (
      c.capturedKind === "file" &&
      c.savedEntry === entry &&
      c.snapshotStage === "capture" &&
      c.savedFileAt !== undefined &&
      ordinal < c.savedFileAt
    ) {
      backups.set(bound, { copy: c.savedFileAt, snapshot: c.snapshot });
      continue;
    }
    if (
      c.claimOperation === c.snapshotClaim &&
      c.claimRelation === "entry" &&
      c.claimHold?.entry === entry &&
      c.claimHold.read < ordinal &&
      claimedLookup(row, entry)
    ) {
      held.set(c.claimOperation, event);
      continue;
    }
    if (c.snapshotStage !== "recheck" || c.mutationIndex === undefined) continue;
    const grant = held.get(c.snapshotClaim),
      backup = backups.get(bound);
    if (
      !grant ||
      !backup ||
      grant.row.context.snapshot !== c.snapshot ||
      grant.row.context.port !== c.port ||
      grant.row.context.unit !== c.unit ||
      grant.row.context.closure !== c.closure ||
      grant.row.context.mutationIndex !== c.mutationIndex ||
      backup.snapshot === c.snapshot ||
      backup.copy >= (grant.row.context.claimHold?.read ?? 0) ||
      grant.ordinal >= ordinal
    )
      continue;
    const since = c.mutationIndex;
    const write = commits.get(scope)?.find((candidate) => candidate >= since);
    if (write === undefined || alreadyChecked.has(write)) continue;
    alreadyChecked.add(write);
    checked.set(c.snapshotClaim, row);
  }
  return checked;
};

/** The first preimage for this closure is a new rollback decision even when an
 * earlier closure already acquired the native path. Require the real later no-follow
 * preimage and a matching table entry with both its live native holders. */
export const heldClaimPreimageChecks = (
  rows: readonly FirstWorkRow[],
  rechecks: ReadonlyMap<string, FirstWorkRow> = new Map(),
) => {
  const preimages = new Map(rechecks);
  for (const row of rows) {
    const c = row.context;
    if (
      row.kind === "metadata" &&
      row.operation === "lstat" &&
      row.count === 1 &&
      c.holder &&
      (c.unit || c.closure) &&
      c.snapshot &&
      c.snapshotClaim &&
      c.snapshotStage === "capture" &&
      c.entryKind &&
      c.entryKind === c.capturedKind &&
      c.snapshotEntry &&
      row.sources.length === 1 &&
      row.sources[0] === c.snapshotEntry
    )
      preimages.set(c.snapshotClaim, row);
  }
  const credited = new Set<string>();
  return (previous: number | undefined, row: FirstWorkRow, ordinal: number) => {
    const c = row.context,
      hold = c.claimHold;
    const preimage = c.claimOperation && preimages.get(c.claimOperation);
    if (
      !preimage ||
      !hold ||
      !claimedLookup(row, hold.entry) ||
      previous === undefined ||
      !(previous < hold.read && hold.read < ordinal && ordinal < (preimage.ordinals?.[0] ?? 0)) ||
      preimage.context.snapshot !== c.snapshot ||
      preimage.context.unit !== c.unit ||
      preimage.context.closure !== c.closure ||
      preimage.sources[0] !== hold.entry
    )
      return false;
    const key = JSON.stringify([
      c.transaction,
      c.unit,
      c.closure,
      hold.entry,
      row.operation,
      row.input,
      row.options,
    ]);
    if (credited.has(key)) return false;
    credited.add(key);
    return true;
  };
};
