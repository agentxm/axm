import { stagedDocument } from "./workspace-observation-insertion-writes.js";
import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

const primitive = (row: FirstWorkRow) => row.operation.replace(/^promises\./u, "");
const projectDocument = (row: FirstWorkRow) =>
  row.sources.length === 1 &&
  (row.sources[0] === "<workspace>/axm.json" || row.sources[0] === "<workspace>/axm.lock");

/** A document that passed a workspace query can still change before its native rollback claim.
 * Require the actual lease, a regular file, and a completed, version-confirmed journal copy. */
export const claimedDocumentCopies = (rows: readonly FirstWorkRow[]) => {
  const claims = new Map<string, { read: number; admitted: number }>();
  const confirmations = new Map<string, Map<string, FirstWorkRow>>();
  const ambiguous = new Set<string>();
  const identity = (row: FirstWorkRow) => {
    const c = row.context;
    return JSON.stringify([
      c.snapshot,
      c.snapshotClaim,
      c.snapshotEntry,
      c.unit,
      c.closure,
      c.port,
      c.version,
      c.byteReads,
    ]);
  };
  for (const row of rows) {
    const c = row.context,
      file = row.sources[0],
      at = row.ordinals?.[0];
    if (
      !projectDocument(row) ||
      row.kind !== "metadata" ||
      !c.holder ||
      !c.unit ||
      c.port === undefined ||
      !c.snapshot ||
      !c.snapshotClaim ||
      c.snapshotEntry !== file ||
      c.savedEntry !== file ||
      c.nativeStatus !== "success" ||
      at === undefined
    )
      continue;
    const id = identity(row);
    const lease = c.claimGrant ?? c.claimHold;
    if (
      primitive(row) === "lstat" &&
      c.claimStage === "admit" &&
      c.claimRelation === "entry" &&
      c.claimAcquired &&
      c.transaction !== undefined &&
      c.claimOperation === c.snapshotClaim &&
      c.entryKind === "file" &&
      c.capturedKind === "file" &&
      lease?.entry === file &&
      lease &&
      lease.read < (c.claimGrant?.published ?? at) &&
      (c.claimGrant?.published ?? lease.read) < at
    ) {
      if (row.count !== 1 || claims.has(id)) ambiguous.add(id);
      claims.set(id, { read: lease.read, admitted: at });
    }
    const op = primitive(row);
    if ((op !== "stat" && op !== "access") || c.versionSourcePort !== c.port) continue;
    const stage = c.snapshotStage;
    if (
      !(
        stage === "capture" &&
        c.contentGuard === "before" &&
        c.documentUse === "rollback" &&
        c.documentClaim === c.snapshotClaim &&
        c.versionProbe
      ) &&
      !(stage === "copied" && c.copiedEntry === file)
    )
      continue;
    const pair = confirmations.get(id) ?? new Map();
    const part = JSON.stringify([stage, op]);
    if (row.count !== 1 || pair.has(part)) ambiguous.add(id);
    pair.set(part, row);
    confirmations.set(id, pair);
  }
  return (previous: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const a = previous.context,
      b = row.context,
      id = identity(row);
    const grant = claims.get(id),
      checks = confirmations.get(id);
    if (
      !grant ||
      !checks ||
      checks.size !== 4 ||
      ambiguous.has(id) ||
      a.scope === undefined ||
      !a.active ||
      !a.boundPort ||
      !a.observations ||
      !a.holder ||
      (a.contentGuard !== "before" && a.contentGuard !== "after") ||
      a.versionSourcePort === undefined ||
      a.versionSourcePort !== b.versionSourcePort ||
      a.nativeStatus !== "success" ||
      a.version !== b.version ||
      a.byteReads !== b.byteReads ||
      !b.byteReads ||
      previous.input !== row.input ||
      previous.options !== row.options ||
      previous.operation !== row.operation ||
      previous.result !== row.result
    )
      return false;
    const prior = previous.ordinals?.filter((index) => index < ordinal).at(-1);
    if (
      prior === undefined ||
      prior >= grant.read ||
      grant.admitted >= ordinal ||
      checks.get(JSON.stringify(["capture", primitive(row)])) !== row
    )
      return false;
    return ["stat", "access"].every((op) => {
      const capture = checks.get(JSON.stringify(["capture", op]));
      const copy = checks.get(JSON.stringify(["copied", op]));
      const start = capture?.ordinals?.[0],
        end = copy?.ordinals?.[0];
      return (
        capture !== undefined &&
        copy !== undefined &&
        start !== undefined &&
        end !== undefined &&
        grant.admitted < start &&
        ordinal < end &&
        capture.result === copy.result &&
        capture.context.versionProbe === b.versionProbe &&
        capture.options === copy.options
      );
    });
  };
};

/** One native version may serve existing bytes. Each new authority must still confirm the file. */
export const materializationDocumentChecks = (
  rows: readonly FirstWorkRow[],
  mutations: readonly {
    readonly operation: string;
    readonly targets: readonly string[];
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
    readonly fileWriteLock?: string | undefined;
  }[],
  reads: ReadonlyMap<number, NativePayloadWitness> = new Map(),
) => {
  const guards = new Map<string, Set<string>>();
  const completedCopies = new Map<string, Set<string>>();
  const publishedSkills = new Set<string>();
  const skillOwner = (row: FirstWorkRow, reader: string) =>
    JSON.stringify([row.context.unit, row.context.closure, reader]);
  const writeClaims = new Map<
    string,
    { read: number; admitted: number; transaction: number; lastFileRead: number | undefined }
  >();
  const claimKey = (row: FirstWorkRow) =>
    JSON.stringify([
      row.context.unit,
      row.context.closure,
      row.context.snapshotClaim,
      row.context.snapshot,
      row.context.fileLock,
      row.context.port,
      row.input,
    ]);
  const copiedFile = (row: FirstWorkRow) =>
    JSON.stringify([
      row.input,
      row.context.snapshot,
      row.context.snapshotClaim,
      row.context.port,
      row.context.unit,
      row.context.closure,
      row.context.byteReads,
      row.context.version,
    ]);
  const probe = (row: FirstWorkRow) =>
    JSON.stringify([
      row.input,
      row.context.versionProbe,
      row.context.port,
      row.context.byteReads,
      row.context.version,
      row.context.unit,
      row.context.closure,
    ]);
  for (const row of rows) {
    const c = row.context;
    const held = c.claimGrant ?? c.claimHold;
    const admission = row.ordinals?.[0];
    if (
      projectDocument(row) &&
      row.kind === "metadata" &&
      primitive(row) === "lstat" &&
      row.count === 1 &&
      admission !== undefined &&
      c.holder &&
      c.unit &&
      c.transaction !== undefined &&
      c.claimAcquired &&
      c.claimStage === "admit" &&
      c.claimRelation === "entry" &&
      c.entryKind === "file" &&
      c.nativeStatus === "success" &&
      c.snapshotClaim &&
      c.snapshotClaim === c.claimOperation &&
      c.snapshotEntry === row.input &&
      c.port !== undefined &&
      held !== undefined &&
      held.entry === row.input &&
      held.read < admission &&
      (c.claimGrant === undefined ||
        (held.read < c.claimGrant.published && c.claimGrant.published < admission))
    ) {
      writeClaims.set(claimKey(row), {
        read: held.read,
        admitted: admission,
        transaction: c.transaction,
        lastFileRead: c.lastFileRead,
      });
    }
    if (c.unit && c.publishedSkill) publishedSkills.add(skillOwner(row, c.publishedSkill));
    if (
      projectDocument(row) &&
      row.kind === "metadata" &&
      c.port !== undefined &&
      c.holder &&
      c.unit &&
      c.snapshot &&
      c.snapshotClaim &&
      c.snapshotStage === "copied" &&
      c.nativeStatus === "success" &&
      c.copiedEntry === row.sources[0] &&
      c.snapshotEntry === c.copiedEntry
    ) {
      const ops = completedCopies.get(copiedFile(row)) ?? new Set<string>();
      ops.add(primitive(row));
      completedCopies.set(copiedFile(row), ops);
    }
    if (
      !projectDocument(row) ||
      row.kind !== "metadata" ||
      !c.holder ||
      !c.versionProbe ||
      c.nativeStatus !== "success" ||
      c.contentGuard !== "before" ||
      !(c.byteReads && c.byteReads > 0)
    )
      continue;
    const ops = guards.get(probe(row)) ?? new Set<string>();
    ops.add(primitive(row));
    guards.set(probe(row), ops);
  }
  const confirmed = (row: FirstWorkRow) => {
    const ops = row.context.versionProbe && guards.get(probe(row));
    return ops && ops.has("stat") && ops.has("access");
  };
  const checkedPatch = new Set<string>();
  const accepted = new Map<string, string>();
  const owner = (r: FirstWorkRow) => JSON.stringify([r.context.unit, r.context.closure]);
  for (const row of rows) {
    const c = row.context;
    if (
      c.documentUse === "compare" &&
      c.acceptedWriter &&
      c.unit &&
      confirmed(row) &&
      row.sources[0] === "<workspace>/axm.lock"
    )
      accepted.set(c.acceptedWriter, owner(row));
  }
  const satisfied = new Set<string>();
  return (before: FirstWorkRow, after: FirstWorkRow) => {
    const a = before.context,
      b = after.context,
      op = primitive(after);
    const perConsumer = JSON.stringify([b.unit, b.closure, b.documentUse, after.sources[0], op]);
    const mutation = b.settingsMutation;
    if (
      mutation?.stage === "patch" &&
      a.settingsMutation?.stage === "selected" &&
      mutation.owner === a.settingsMutation.owner &&
      before.sources[0] === "<workspace>/axm.json" &&
      after.sources[0] === before.sources[0] &&
      a.holder &&
      b.holder &&
      a.transaction !== undefined &&
      a.transaction === b.transaction &&
      a.versionSourcePort !== undefined &&
      a.versionSourcePort === b.versionSourcePort &&
      a.port === a.versionSourcePort &&
      b.port === b.versionSourcePort &&
      a.closure === b.closure &&
      a.unit === b.unit &&
      a.versionProbe !== b.versionProbe &&
      a.version === b.version &&
      a.byteReads === b.byteReads &&
      primitive(before) === op &&
      (op === "stat" || op === "access") &&
      confirmed(before) &&
      confirmed(after) &&
      before.result === after.result
    ) {
      const key = JSON.stringify([mutation.owner, after.input, op]);
      if (!checkedPatch.has(key)) {
        checkedPatch.add(key);
        return "confirmed-the-current-settings-patch-base-after-selecting-its-logical-edit";
      }
    }
    const file = after.sources[0];
    const priorAt = before.ordinals?.at(-1),
      currentAt = after.ordinals?.[0];
    const grant =
      b.snapshotStage === "recheck" && b.snapshotClaim
        ? writeClaims.get(claimKey(after))
        : undefined;
    const patch = b.lastFileRead === undefined ? undefined : reads.get(b.lastFileRead);
    if (
      grant !== undefined &&
      patch?.outcome === "present" &&
      !patch.unexplained &&
      patch.holder &&
      /readFile(?:Sync)?$/u.test(patch.operation) &&
      patch.target === file &&
      patch.sequence === b.mutationIndex &&
      patch.fileLock === b.fileLock &&
      patch.unit === b.unit &&
      patch.closure === b.closure &&
      priorAt !== undefined &&
      currentAt !== undefined &&
      priorAt < grant.read &&
      grant.admitted < currentAt &&
      grant.lastFileRead === b.lastFileRead &&
      file === before.sources[0] &&
      file === b.snapshotEntry &&
      !a.snapshotClaim &&
      a.holder &&
      (b.transaction === undefined || grant.transaction === b.transaction) &&
      (a.transaction === undefined || grant.transaction === a.transaction) &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      primitive(before) === op &&
      a.versionSourcePort !== undefined &&
      a.port === a.versionSourcePort &&
      a.port === b.port &&
      a.versionSourcePort === b.versionSourcePort &&
      a.version === b.version &&
      b.versionProbe !== a.versionProbe &&
      confirmed(before) &&
      confirmed(after) &&
      (op === "stat" || op === "access") &&
      before.result === after.result &&
      before.options === after.options &&
      b.mutationIndex !== undefined
    ) {
      const at = b.mutationIndex;
      const key = JSON.stringify([b.unit, b.closure, file, at, op]);
      if (stagedDocument(mutations, at, b)?.file === file && !satisfied.has(key)) {
        satisfied.add(key);
        return "rechecked-the-rendered-document-at-its-native-claim-before-atomic-publication";
      }
    }
    if (satisfied.has(perConsumer)) return undefined;
    const copied =
      a.snapshotStage === "copied" ? completedCopies.get(copiedFile(before)) : undefined;
    // The backup identifies bytes for rollback. The accepted batch selects the document it
    // will change. Require the physical copy and the same unit's later locked publication.
    if (
      b.acceptedBatchBase &&
      b.unit &&
      b.unit === a.unit &&
      b.closure === a.closure &&
      after.sources[0] === "<workspace>/axm.lock" &&
      before.sources[0] === after.sources[0] &&
      b.holder &&
      copied?.has("stat") &&
      copied.has("access") &&
      a.savedFileAt !== undefined &&
      a.savedEntry === before.sources[0] &&
      a.savedFileAt < (before.ordinals?.[0] ?? 0) &&
      (before.ordinals?.[0] ?? Infinity) < (after.ordinals?.[0] ?? 0) &&
      a.versionSourcePort !== undefined &&
      a.port === a.versionSourcePort &&
      b.versionSourcePort === a.port &&
      b.port === a.port &&
      a.version === b.version &&
      a.byteReads === b.byteReads &&
      confirmed(after) &&
      ["stat", "access"].includes(op) &&
      primitive(before) === op &&
      before.result === after.result &&
      before.options === after.options &&
      a.mutationIndex === b.mutationIndex &&
      b.mutationIndex !== undefined
    ) {
      const key = JSON.stringify([b.unit, b.closure, "accepted-batch", op]);
      const publish = mutations
        .slice(b.mutationIndex)
        .find(
          (write) =>
            write.operation === "rename" &&
            write.unit === b.unit &&
            write.closure === b.closure &&
            write.fileWriteLock &&
            write.targets.length === 2 &&
            write.targets[0]?.startsWith("<workspace>/axm.lock.tmp.") &&
            write.targets[1] === after.sources[0],
        );
      if (publish && !satisfied.has(key)) {
        satisfied.add(key);
        return "selected-the-current-accepted-package-base-after-preserving-the-rollback-copy";
      }
    }
    if (
      ["stat", "access"].includes(op) &&
      copied?.has("stat") &&
      copied.has("access") &&
      b.documentUse === "prepare" &&
      b.skillReader &&
      b.scope !== undefined &&
      b.unit &&
      b.holder &&
      confirmed(after) &&
      before.sources[0] === after.sources[0] &&
      before.result === after.result &&
      a.versionSourcePort !== undefined &&
      a.versionSourcePort === b.versionSourcePort &&
      a.version === b.version &&
      a.byteReads === b.byteReads &&
      owner(before) === owner(after) &&
      publishedSkills.has(skillOwner(after, b.skillReader))
    ) {
      satisfied.add(perConsumer);
      return "selected-current-skill-source-after-its-closure-preserved-the-rollback-file";
    }
    if (!(
      ["stat", "access"].includes(op) &&
      primitive(before) === op &&
      confirmed(before) &&
      confirmed(after) &&
      a.versionProbe !== b.versionProbe &&
      a.unit &&
      b.unit &&
      b.holder &&
      before.sources[0] === after.sources[0] &&
      before.result === after.result &&
      a.version === b.version &&
      a.byteReads === b.byteReads &&
      b.documentUse
    ))
      return undefined;
    let reason: string | undefined;
    if (
      a.documentUse === "verify" &&
      b.documentUse === "rollback" &&
      a.unit !== b.unit &&
      b.documentClaim &&
      a.acceptedComparison &&
      accepted.get(a.acceptedComparison) === owner(before)
    ) {
      reason = "new-rollback-owner-confirmed-its-own-document";
    } else if (owner(before) === owner(after) && b.publishedSkill) {
      const settings = after.sources[0] === "<workspace>/axm.json";
      if (
        a.documentUse === "prepare" &&
        a.skillReader === b.publishedSkill &&
        ((settings && b.documentUse === "membership" && b.skillReader === a.skillReader) ||
          (!settings && b.documentUse === "compare" && b.acceptedWriter))
      ) {
        reason = "accepted-material-read-before-current-membership-or-lock-comparison";
      }
      if (
        b.documentUse === "verify" &&
        b.scope !== undefined &&
        a.scope !== b.scope &&
        b.acceptedComparison &&
        accepted.get(b.acceptedComparison) === owner(after) &&
        ((settings && a.documentUse === "membership" && a.skillReader === b.publishedSkill) ||
          (!settings && a.documentUse === "compare" && a.acceptedWriter === b.acceptedComparison))
      ) {
        reason = "confirmed-current-document-after-materialization-and-accepted-row-comparison";
      }
    }
    // The final verifier reselects its own current document after the same unit's
    // durable publication. Repeated consumers in that verifier cannot claim the gate twice.
    if (
      !reason &&
      owner(before) === owner(after) &&
      b.documentUse === "verify" &&
      b.boundary === "verification" &&
      b.freshBoundary === "verification" &&
      b.boundPort &&
      b.scope !== undefined &&
      b.scope !== a.scope &&
      a.mutationIndex !== undefined &&
      b.mutationIndex !== undefined &&
      b.mutationIndex <= mutations.length &&
      b.mutationIndex > a.mutationIndex &&
      mutations
        .slice(a.mutationIndex, b.mutationIndex)
        .some(
          (write) =>
            write.unit === b.unit &&
            write.closure === b.closure &&
            ["rename", "writeFile"].includes(write.operation) &&
            ["<workspace>/axm.json", "<workspace>/axm.lock"].includes(write.targets.at(-1) ?? ""),
        )
    )
      reason = "verified-current-document-after-the-unit-published";
    if (reason) satisfied.add(perConsumer);
    return reason;
  };
};
