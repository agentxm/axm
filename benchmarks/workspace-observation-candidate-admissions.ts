import { hash } from "node:crypto";
import type { NativePayloadWitness } from "./workspace-observation-derived-inputs.js";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

interface NativeEvent {
  readonly row: FirstWorkRow;
  readonly ordinal: number;
}

const candidateSeal = "axm.candidate.seal";
const candidateAdmission = "axm.candidate.admission";

const memberKey = (label: string) => hash("sha256", label, "hex").slice(0, 24);

/** Decode the material labels that actually entered a framed native hash.
 * File data and link values are consumed in their grammar positions, including
 * when their contents literally name a label or the word "absent". */
export const observeMaterialEntries = () => {
  let slot: "label" | "kind" | "mode" | "bytes" | "link" | "invalid" = "label";
  let label = "";
  const files: string[] = [],
    absent: string[] = [];
  const part = (value: string | Uint8Array) => {
    switch (slot) {
      case "label":
        if (typeof value !== "string") {
          slot = "invalid";
          return;
        }
        label = memberKey(value);
        slot = "kind";
        return;
      case "kind":
        switch (value) {
          case "absent":
            absent.push(label);
            slot = "label";
            return;
          case "directory":
            slot = "label";
            return;
          case "symlink":
            slot = "link";
            return;
          case "file":
            slot = "mode";
            return;
          default:
            slot = "invalid";
            return;
        }
      case "mode":
        slot = typeof value === "string" && /^\d+$/u.test(value) ? "bytes" : "invalid";
        return;
      case "bytes":
        if (!(value instanceof Uint8Array)) {
          slot = "invalid";
          return;
        }
        files.push(label);
        slot = "label";
        return;
      case "link":
        slot = typeof value === "string" ? "label" : "invalid";
        return;
      case "invalid":
        return;
    }
  };
  return {
    part,
    complete: () =>
      slot === "label" && files.length && absent.length ? { files, absent } : undefined,
  };
};

const physicalAbsences = (row: FirstWorkRow, files: ReadonlyMap<string, number>) => {
  const entries = row.context.materialEntries;
  if (!entries || entries.files.length !== files.size || !files.size) return;
  const framedFiles = new Set(entries.files);
  // If the complete set of relative file labels matches the physically read
  // files under this root, absent labels in this same frame use that root too.
  if (
    framedFiles.size !== files.size ||
    [...files.keys()].some(
      (path) =>
        !path.startsWith("<workspace>/") ||
        !framedFiles.has(memberKey(path.slice("<workspace>/".length))),
    )
  )
    return;
  return new Set(entries.absent);
};

/** One independently returned buffer per file, with real holder state on both sides. */
const materialReads = (
  event: NativeEvent,
  payloads: ReadonlyMap<number, NativePayloadWitness>,
  candidate?: string,
) => {
  const row = event.row;
  const ordinals = row.context.sourceReads;
  if (!ordinals?.length || ordinals.length !== row.sources.length) return undefined;
  const reads = new Map<string, number>();
  for (const [i, ordinal] of ordinals.entries()) {
    const read = payloads.get(ordinal);
    if (
      !read ||
      read.unexplained ||
      read.outcome !== "present" ||
      read.target !== row.sources[i] ||
      !/readFile(?:Sync)?$/u.test(read.operation) ||
      read.holder !== (candidate !== undefined)
    )
      return undefined;
    if (
      candidate &&
      (!read.materialGate ||
        read.materialGate.name !== candidateAdmission ||
        hash("sha256", read.materialGate.candidate, "hex").slice(0, 24) !== candidate ||
        read.scope?.id !== row.context.scope)
    )
      return undefined;
    reads.set(read.target, ordinal);
  }
  return reads;
};

const operand = (row: FirstWorkRow) => JSON.stringify([row.operation, row.input, row.options]);
const nativeOrigin = (row: FirstWorkRow) => row.context.nativeOrigin?.replace(/\[\d+\]/gu, "");

/** A seal commits to a plan and its native materials. Join the recomputed ID to
 * the material hash actually consumed under the native holder. An unrelated
 * execution or extra lookup under the same holder supplies no new decision. */
export const confirmedCandidateAdmissions = (
  events: readonly NativeEvent[],
  payloads: ReadonlyMap<number, NativePayloadWitness>,
) => {
  const unlockedHashes = new Map<string, NativeEvent>();
  const seals = new Map<
    string,
    {
      material: NativeEvent;
      frame: NativeEvent;
      files: Map<string, number>;
      absent: ReadonlySet<string> | undefined;
      domainAt: number | undefined;
    }
  >();
  const verified = new Map<
    number,
    {
      checked: NativeEvent;
      seal: NonNullable<ReturnType<typeof seals.get>>;
      absent: ReadonlySet<string> | undefined;
    }
  >();
  const checkedCount = new Map<number, number>();
  const first = new Map<string, number>();
  const preparation = new Map<string, number>();
  const selection = (row: FirstWorkRow, scope: number | undefined) =>
    JSON.stringify([
      row.context.readExecution,
      scope,
      operand(row),
      row.result,
      row.context.nativeStatus,
      nativeOrigin(row),
    ]);
  const frameCounts = new Map<string, number>();
  for (const event of events) {
    const { row, ordinal } = event;
    const c = row.context;
    if (
      row.kind === "metadata" &&
      !c.holder &&
      c.active &&
      c.observations &&
      c.scope !== undefined &&
      c.readExecution
    ) {
      const key = selection(row, c.scope);
      if (!preparation.has(key)) preparation.set(key, ordinal);
    }
    if (
      row.kind === "metadata" &&
      c.holder &&
      c.scope !== undefined &&
      c.candidateStage === candidateAdmission
    ) {
      const key = JSON.stringify([c.scope, operand(row)]);
      if (!first.has(key)) first.set(key, ordinal);
    }
    if (row.kind !== "hash" || row.operation !== "Hash.digest" || row.options !== "sha256")
      continue;
    if (!c.holder && c.readExecution) {
      const key = (result: string) => JSON.stringify([c.readExecution, result]);
      const frame = c.candidateFrame;
      if (c.candidateStage === candidateSeal && frame) {
        frameCounts.set(c.readExecution, 1 + (frameCounts.get(c.readExecution) ?? 0));
        const material = unlockedHashes.get(key(frame.materials));
        const files =
          material &&
          material.row.context.candidateStage === candidateSeal &&
          material.row.context.candidateProof === c.candidateProof &&
          materialReads(material, payloads);
        if (material && files)
          seals.set(frame.id, {
            material,
            frame: event,
            files,
            absent: physicalAbsences(material.row, files),
            domainAt: frame.domain ? unlockedHashes.get(key(frame.domain))?.ordinal : undefined,
          });
      }
      unlockedHashes.set(key(row.result), event);
      continue;
    }
    const seal = c.candidateProof && seals.get(c.candidateProof);
    if (
      !seal ||
      !c.holder ||
      c.scope === undefined ||
      c.candidateStage !== candidateAdmission ||
      seal.frame.row.context.candidateFrame?.materials !== row.result
    )
      continue;
    const files = materialReads(event, payloads, c.candidateProof);
    if (
      files &&
      files.size === seal.files.size &&
      [...files].every(
        ([path, order]) => seal.files.has(path) && (seal.files.get(path) ?? Infinity) < order,
      )
    ) {
      checkedCount.set(c.scope, 1 + (checkedCount.get(c.scope) ?? 0));
      verified.set(c.scope, { checked: event, seal, absent: physicalAbsences(row, files) });
    }
  }
  return (prior: FirstWorkRow, row: FirstWorkRow, ordinal: number) => {
    const a = prior.context,
      b = row.context;
    if (row.kind === "hash" && prior.kind === "hash" && b.scope !== undefined) {
      const matched = verified.get(b.scope);
      return (
        matched !== undefined &&
        checkedCount.get(b.scope) === 1 &&
        matched.checked.ordinal === ordinal &&
        prior === matched.seal.material.row &&
        matched.seal.material.ordinal < matched.seal.frame.ordinal &&
        matched.seal.frame.ordinal < ordinal &&
        !!a.readExecution &&
        a.readExecution === b.readExecution &&
        frameCounts.get(a.readExecution) === 1 &&
        b.active === true &&
        b.observations === true &&
        b.freshBoundary === "verification" &&
        a.materialFileParts === matched.seal.files.size &&
        b.materialFileParts === matched.seal.files.size &&
        a.materialFileParts > 0 &&
        operand(prior) === operand(row) &&
        prior.result === row.result
      );
    }
    if (
      row.kind !== "metadata" ||
      prior.kind !== "metadata" ||
      a.holder ||
      !b.holder ||
      !b.active ||
      !b.observations ||
      b.scope === undefined ||
      a.scope === b.scope ||
      b.candidateStage !== candidateAdmission ||
      b.freshBoundary !== "verification" ||
      !a.readExecution ||
      a.readExecution !== b.readExecution ||
      frameCounts.get(a.readExecution) !== 1 ||
      !b.candidateProof ||
      !prior.ordinals?.length ||
      row.sources.length !== 1 ||
      prior.result !== row.result ||
      !b.nativeStatus ||
      b.nativeStatus !== a.nativeStatus ||
      !["success", "ENOENT"].includes(b.nativeStatus) ||
      operand(prior) !== operand(row) ||
      first.get(JSON.stringify([b.scope, operand(row)])) !== ordinal
    )
      return false;
    const match = verified.get(b.scope);
    const source = row.sources[0];
    if (
      !source ||
      !match ||
      a.readExecution !== match.seal.frame.row.context.readExecution ||
      b.candidateProof !== match.seal.frame.row.context.candidateFrame?.id
    )
      return false;
    // File status can precede reading that exact selected material. Other
    // native selections are made only after the entire admission hash succeeds.
    const earlierRead = a.active && a.observations && a.scope !== undefined;
    const earlierSeal =
      a.candidateStage === candidateSeal &&
      a.candidateProof === match.seal.frame.row.context.candidateProof;
    if (
      (earlierRead || earlierSeal) &&
      prior.ordinals.some((n) => n < match.seal.frame.ordinal) &&
      (match.seal.files.has(source) ||
        (b.nativeStatus === "ENOENT" &&
          source.startsWith("<workspace>/") &&
          match.seal.absent?.has(memberKey(source.slice("<workspace>/".length))) &&
          match.absent?.has(memberKey(source.slice("<workspace>/".length))))) &&
      /(?:^|\.)lstat(?:Sync)?$/iu.test(row.operation) &&
      ordinal < match.checked.ordinal
    )
      return true;
    const origin = nativeOrigin(prior),
      domainAt = match.seal.domainAt;
    // An independent preflight between sealing and lock acquisition can observe the
    // operand again. The locked reader still has to validate its own original
    // selection. Match that observation to the seal's scope and domain digest.
    const sealed = match.seal.frame.row.context;
    const selectedAt = preparation.get(selection(row, sealed.scope));
    const interveningPreflight =
      a.scope !== sealed.scope &&
      a.freshBoundary === "verification" &&
      a.syncConfirmation !== undefined &&
      a.syncPreparation !== undefined &&
      a.syncPreparation === sealed.syncPreparation &&
      selectedAt !== undefined &&
      domainAt !== undefined &&
      selectedAt < domainAt &&
      prior.ordinals.some((n) => match.seal.frame.ordinal < n && n < ordinal);
    return (
      !!earlierRead &&
      domainAt !== undefined &&
      (prior.ordinals.some((n) => n < domainAt) || interveningPreflight) &&
      match.checked.ordinal < ordinal &&
      !!origin &&
      origin === nativeOrigin(row)
    );
  };
};
