import { hash } from "node:crypto";
import { extensionTypeForManifestFilename } from "@agentxm/extension-model/unstable/extensions/common";
import type { FirstWorkRow } from "./workspace-observation-first-work.js";

/** The selected payload recorder supplies these rows after comparing actual native read authorities. */
export interface NativePayloadWitness {
  readonly fileLock?: string | undefined;
  readonly retirement?: string | undefined;
  readonly insertionRead?: { readonly lock: string; readonly gate: "before" | "after" } | undefined;
  readonly sequence?: number | undefined;
  readonly mutation?: number | undefined;
  readonly ordinal?: number | undefined;
  readonly admission?: string | undefined;
  readonly materialGate?:
    { readonly id: string; readonly candidate: string; readonly name: string } | undefined;
  readonly treeOperand?: string | undefined;
  readonly treeRoot?: boolean | undefined;
  readonly extractedDirectory?:
    { readonly root: string; readonly state: "empty" | "written" } | undefined;
  readonly outcome?: string | undefined;
  readonly operation: string;
  readonly target: string;
  readonly holder: boolean;
  readonly scope?: { readonly id: number } | undefined;
  readonly closure?: string | undefined;
  readonly unit?: string | undefined;
  readonly cause?: string | undefined;
  readonly materialReview?:
    { readonly stage?: string | undefined; readonly owner: string } | undefined;
  readonly unexplained: boolean;
}

const selectedPayloads = (
  work: FirstWorkRow,
  reads: ReadonlyMap<number, NativePayloadWitness>,
  confirmed?: (file: NativePayloadWitness) => boolean,
) => {
  const ordinals =
    work.context.sourceReads ??
    (work.context.sourceRead === undefined ? undefined : [work.context.sourceRead]);
  if (!ordinals?.length || ordinals.length !== work.sources.length) return undefined;
  const selected: NativePayloadWitness[] = [];
  for (const [index, ordinal] of ordinals.entries()) {
    const read = reads.get(ordinal);
    if (
      !read ||
      read.unexplained ||
      !/readFile(?:Sync)?$/u.test(read.operation) ||
      work.sources[index]?.replace(/#(?:frontmatter|rules-region)$/u, "") !== read.target ||
      (work.context.scope !== read.scope?.id && !confirmed?.(read)) ||
      work.context.holder !== read.holder ||
      ((work.context.closure ?? work.context.unit) !== (read.closure ?? read.unit) &&
        (read.holder ||
          read.scope === undefined ||
          read.closure !== undefined ||
          read.unit !== undefined))
    )
      return undefined;
    selected.push(read);
  }
  return selected;
};

/** A tree's unique physical root and all independently selected regular-file buffers.
 * A framed calculation over one retained buffer or an unobserved root returns no proof. */
export const readPhysicalTree = (
  work: FirstWorkRow,
  reads: ReadonlyMap<number, NativePayloadWitness>,
) => {
  const root = work.context.treeOperand;
  if (work.kind !== "hash" || !root || !work.context.sourceReads?.length) return undefined;
  const files = selectedPayloads(work, reads);
  if (
    !files?.length ||
    !files.every((r) => r.treeOperand === root && !r.treeRoot && r.outcome === "present")
  )
    return undefined;
  const first = Math.min(...work.context.sourceReads);
  for (const [ordinal, r] of reads) {
    if (
      ordinal >= first ||
      r.treeOperand !== root ||
      !r.treeRoot ||
      r.unexplained ||
      r.outcome !== "present" ||
      !/readdir(?:Sync)?$/u.test(r.operation) ||
      r.scope?.id !== work.context.scope ||
      r.holder !== work.context.holder ||
      (r.closure ?? r.unit) !== (work.context.closure ?? work.context.unit)
    )
      continue;
    return root;
  }
  return undefined;
};

/** A package reader may have already supplied the manifest to the strict walk. Its
 * native bytes still belong to the same observed root if they were selected under
 * the exact phase and pathname. An unscoped or physically stamped foreign file
 * never inherits this evidence. */
const canonicalPackageListed = (
  work: FirstWorkRow,
  files: readonly NativePayloadWitness[],
  reads: ReadonlyMap<number, NativePayloadWitness>,
  after: number,
) => {
  const root = work.context.treeOperand;
  if (!root || !files.length || !files.every((r) => r.ordinal !== undefined && r.ordinal > after))
    return false;
  const lastFile = Math.max(...files.map((f) => f.ordinal ?? -Infinity));
  const end = work.context.selectedThrough ?? lastFile;
  if (lastFile > end) return false;
  for (const [ordinal, r] of reads) {
    if (
      ordinal <= after ||
      ordinal > end ||
      !(
        (r.treeOperand === root && r.treeRoot) ||
        (work.context.scope !== undefined &&
          r.treeOperand === undefined &&
          r.target === work.context.workspaceTree &&
          r.target.startsWith("<workspace>/"))
      ) ||
      r.outcome !== "present" ||
      r.unexplained ||
      !/readdir(?:Sync)?$/u.test(r.operation) ||
      r.scope?.id !== work.context.scope ||
      r.holder !== work.context.holder ||
      (r.closure ?? r.unit) !== (work.context.closure ?? work.context.unit)
    )
      continue;
    if (
      files.every(
        (f) =>
          f.outcome === "present" &&
          f.target.startsWith(r.target + "/") &&
          (f.treeOperand === root ||
            (f.treeOperand === undefined && work.context.scope !== undefined)),
      )
    )
      return true;
  }
  return false;
};

/** Two ordinary version+readability results from the same native host certify the
 * retained payload selected for the final calculation. Metadata alone never
 * establishes the fresh payload that justified the new hash. */
const confirmedRetainedPayload = (
  selected: NativePayloadWitness,
  final: FirstWorkRow,
  hashOrder: number,
  native: readonly FirstWorkRow[],
) => {
  if (!selected.scope || !final.context.scope) return false;
  const observations = native.filter(
    (r) =>
      r.kind === "metadata" &&
      r.input === selected.target &&
      r.context.holder &&
      r.context.nativeStatus === "success" &&
      r.context.versionSourcePort !== undefined,
  );
  for (const operation of ["promises.stat", "promises.access"]) {
    const current = observations.find(
      (r) =>
        r.operation === operation &&
        r.context.scope === final.context.scope &&
        r.context.candidate === final.context.candidate &&
        r.context.owner === "axm.content.version-before-read" &&
        r.ordinals?.some((n) => n < hashOrder),
    );
    if (
      !current ||
      !observations.some(
        (r) =>
          r.operation === operation &&
          r.options === current.options &&
          r.context.owner === "axm.content.version-after-read" &&
          r.context.scope === selected.scope?.id &&
          r.context.versionSourcePort === current.context.versionSourcePort &&
          r.result === current.result &&
          r.ordinals?.some((n) => n < (current.ordinals?.[0] ?? -Infinity)),
      )
    )
      return false;
  }
  return true;
};

/** A settled unit published its own desired or accepted row. Its one final
 * verification independently opens this package and confirms that row's file.
 * The canonical directory and manifest supply the (type,name) of the unit.
 * No work in a second final verification consumes the same publication. */
export const publishedPackageVerification = (
  mutations: readonly {
    readonly operation: string;
    readonly targets: readonly string[];
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
  }[],
  native: readonly FirstWorkRow[],
  reads: ReadonlyMap<number, NativePayloadWitness>,
) => {
  const checked = new Set<string>();
  return (previous: FirstWorkRow, current: FirstWorkRow, ordinal: number) => {
    const a = previous.context,
      b = current.context,
      root = b.workspaceTree;
    if (
      current.kind !== "hash" ||
      previous.kind !== "hash" ||
      !root?.startsWith("<workspace>/") ||
      root !== a.workspaceTree ||
      !b.treeOperand ||
      b.treeOperand !== a.treeOperand ||
      !b.holder ||
      !b.active ||
      b.freshBoundary !== "verification" ||
      !b.candidate ||
      a.freshBoundary === "verification" ||
      a.scope === undefined ||
      b.scope === undefined ||
      a.scope === b.scope ||
      b.mutationIndex === undefined ||
      !a.sourceReads?.length ||
      !b.sourceReads?.length ||
      a.sourceReads.length !== b.sourceReads.length ||
      b.sourceReads.length !== current.sources.length
    )
      return false;
    const types = new Set(
      current.sources
        .filter((source) => source.slice(0, source.lastIndexOf("/")) === root)
        .map((source) =>
          extensionTypeForManifestFilename(source.slice(source.lastIndexOf("/") + 1)),
        )
        .filter((type) => type !== undefined),
    );
    const type = [...types][0];
    if (types.size !== 1 || !type) return false;
    const unit = hash("sha256", type + ":" + root.slice(root.lastIndexOf("/") + 1), "hex").slice(
      0,
      24,
    );
    if (a.holder && a.unit !== unit) return false;
    const listing = [...reads.values()].find(
      (row) =>
        row.holder &&
        !row.unexplained &&
        row.treeRoot &&
        row.treeOperand === b.treeOperand &&
        row.target === root &&
        row.scope?.id === b.scope &&
        row.outcome === "present" &&
        /readdir(?:Sync)?$/u.test(row.operation) &&
        row.materialGate?.name === "axm.verify.configured-agent-outcomes" &&
        hash("sha256", row.materialGate.candidate, "hex").slice(0, 24) === b.candidate,
    );
    const gate = listing?.materialGate;
    if (!gate || listing?.ordinal === undefined || listing.ordinal > (b.selectedThrough ?? -1))
      return false;
    let fresh = false;
    for (const [index, select] of b.sourceReads.entries()) {
      const priorOrdinal = a.sourceReads[index],
        before = priorOrdinal === undefined ? undefined : reads.get(priorOrdinal);
      const after = reads.get(select),
        source = current.sources[index];
      if (
        !source?.startsWith(root + "/") ||
        !before ||
        !after ||
        priorOrdinal === undefined ||
        priorOrdinal > (a.selectedThrough ?? -1) ||
        select > (b.selectedThrough ?? -1) ||
        before.target !== source ||
        after.target !== source ||
        previous.sources[index] !== source ||
        before.unexplained ||
        after.unexplained ||
        before.outcome !== "present" ||
        after.outcome !== "present" ||
        !/readFile(?:Sync)?$/u.test(before.operation) ||
        !/readFile(?:Sync)?$/u.test(after.operation) ||
        before.holder !== a.holder ||
        (a.holder && before.unit !== unit) ||
        !after.holder ||
        (before.treeOperand && before.treeOperand !== a.treeOperand) ||
        (after.treeOperand && after.treeOperand !== b.treeOperand)
      )
        return false;
      if (
        after.materialGate?.id === gate.id &&
        after.scope?.id === b.scope &&
        select > priorOrdinal
      ) {
        fresh = true;
      } else if (!confirmedRetainedPayload(after, current, ordinal, native)) return false;
    }
    if (!fresh) return false;
    for (let i = b.mutationIndex - 1; i >= 0; i--) {
      const write = mutations[i];
      if (!write || write.operation !== "rename" || write.unit !== unit || write.closure !== unit)
        continue;
      const [temp, target] = write.targets;
      if (
        !temp ||
        (target !== "<workspace>/axm.json" && target !== "<workspace>/axm.lock") ||
        !temp.startsWith(target + ".tmp.") ||
        !mutations
          .slice(0, i)
          .some(
            (m) =>
              m.unit === unit &&
              m.closure === unit &&
              m.operation === "writeFile" &&
              m.targets.includes(temp),
          )
      )
        continue;
      const confirmed = native.filter(
        (r) =>
          r.input === target &&
          r.context.scope === b.scope &&
          r.context.candidate === b.candidate &&
          r.context.holder &&
          r.context.versionSourcePort !== undefined &&
          r.context.nativeStatus === "success" &&
          r.context.owner === "axm.content.version-before-read" &&
          r.ordinals?.some((event) => event < ordinal),
      );
      const stamp = confirmed.find((r) => r.operation === "promises.stat");
      if (
        !stamp ||
        !confirmed.some(
          (r) =>
            r.operation === "promises.access" &&
            r.context.versionSourcePort === stamp.context.versionSourcePort,
        )
      )
        continue;
      const key = JSON.stringify([i, b.treeOperand, current.input, current.options]);
      if (checked.has(key)) return false;
      checked.add(key);
      return true;
    }
    return false;
  };
};

/** A real write to a native consumer separates publication planning from the final
 * outcome. Both the current package bytes and the published consumer must be read
 * by that same final gate. A different package's output does not authorize work. */
export const treeFollowingProjection = (
  previous: FirstWorkRow,
  current: FirstWorkRow,
  reads: ReadonlyMap<number, NativePayloadWitness>,
  mutations: readonly {
    readonly targets: readonly string[];
    readonly operation: string;
    readonly unit?: string | undefined;
    readonly closure?: string | undefined;
    readonly skillPlacement?: { readonly source: string } | undefined;
  }[],
  native: readonly FirstWorkRow[],
  hashOrder: number,
) => {
  const a = previous.context,
    b = current.context;
  if (
    current.kind !== "hash" ||
    previous.kind !== "hash" ||
    !a.holder ||
    !b.holder ||
    !a.unit ||
    a.closure !== a.unit ||
    !a.treeOperand ||
    a.treeOperand !== b.treeOperand ||
    b.freshBoundary !== "verification" ||
    !b.candidate ||
    b.scope === undefined ||
    a.mutationIndex === undefined ||
    b.mutationIndex === undefined ||
    a.mutationIndex >= b.mutationIndex
  )
    return false;
  const before = selectedPayloads(previous, reads);
  const selected = current.context.sourceReads;
  if (
    !before ||
    !selected?.length ||
    selected.length !== current.sources.length ||
    selected.length !== before.length
  )
    return false;
  const after = selected.map((n) => reads.get(n));
  const gate = after.find(
    (r) => r !== undefined && r.scope?.id === b.scope && r.materialGate,
  )?.materialGate;
  if (
    !gate ||
    !["axm.verify.transaction", "axm.verify.configured-agent-outcomes"].includes(gate.name)
  )
    return false;
  let fresh = false;
  for (const [i, r] of after.entries()) {
    if (
      !r ||
      r.unexplained ||
      r.outcome !== "present" ||
      !r.holder ||
      !/readFile(?:Sync)?$/u.test(r.operation) ||
      r.target !== current.sources[i] ||
      r.target !== before[i]?.target ||
      before[i]?.outcome !== "present"
    )
      return false;
    if (
      r.materialGate?.id === gate.id &&
      r.scope?.id === b.scope &&
      r.ordinal !== before[i]?.ordinal
    ) {
      fresh = true;
      continue;
    }
    if (!confirmedRetainedPayload(r, current, hashOrder, native)) return false;
  }
  if (!fresh) return false;
  for (const mutation of mutations.slice(a.mutationIndex, b.mutationIndex)) {
    if (mutation.unit !== a.unit || mutation.closure !== a.closure) continue;
    const target = mutation.targets.at(-1);
    if (!target) continue;
    if (mutation.operation === "symlink" && mutation.skillPlacement) {
      const source = mutation.skillPlacement.source;
      if (
        before.some((r) => r.target === source + "/SKILL.md") &&
        native.some(
          (r) =>
            r.kind === "metadata" &&
            /readlink$/iu.test(r.operation) &&
            r.input === target &&
            r.context.nativeLinkReferent === source &&
            r.context.nativeStatus === "success" &&
            r.context.freshBoundary === b.freshBoundary &&
            r.context.scope === b.scope &&
            r.context.candidate === b.candidate,
        )
      )
        return true;
      continue;
    }
    if (mutation.operation !== "writeFile" && mutation.operation !== "rename") continue;
    const filename = target.split("/").at(-1);
    const selected =
      (filename === ".mcp.json" && before.some((r) => r.target.endsWith("/mcp.json"))) ||
      (/^<workspace>\/\.[^/]+\/settings\.json$/u.test(target) &&
        before.some((r) => r.target.endsWith("/hook.json"))) ||
      (target === "<workspace>/AGENTS.md" && before.some((r) => r.target.endsWith("/rule.json"))) ||
      (target.includes("/agents/") &&
        filename?.endsWith(".md") &&
        before.some((r) => r.target.endsWith("/subagent.json")) &&
        before.some((r) => r.target.endsWith("/src/" + filename)));
    if (
      selected &&
      [...reads.values()].some(
        (r) =>
          r.target === target &&
          r.materialGate?.id === gate.id &&
          r.outcome === "present" &&
          !r.unexplained &&
          /readFile(?:Sync)?$/u.test(r.operation),
      )
    )
      return true;
  }
  return false;
};

/** A native rollback copy has an independently confirmed source, destination and
 * completion ordinal. Its binary SHA belongs to a different input decision
 * than an earlier preview, or a later writer that must check for foreign edits. */
const copiedFileComparison = (
  prior: FirstWorkRow,
  row: FirstWorkRow,
  before: NativePayloadWitness,
  after: NativePayloadWitness,
) => {
  const a = prior.context,
    b = row.context;
  const file = after.target;
  const initial = prior.ordinals?.[0],
    current = row.ordinals?.[0];
  if (
    row.operation !== "Hash.digest" ||
    row.options !== "sha256" ||
    prior.options !== row.options ||
    prior.input !== row.input ||
    prior.result !== row.result ||
    prior.count !== 1 ||
    row.count !== 1 ||
    initial === undefined ||
    current === undefined ||
    initial >= current ||
    before.target !== file ||
    before.ordinal === undefined ||
    after.ordinal === undefined ||
    before.ordinal >= after.ordinal ||
    before.outcome !== "present" ||
    after.outcome !== "present" ||
    !b.holder ||
    !b.unit ||
    b.unit !== b.closure ||
    !b.fileLock ||
    !b.snapshotClaim ||
    !b.snapshot ||
    b.snapshotEntry !== file ||
    !(b.nativeClaims && b.nativeClaims > (a.nativeClaims ?? 0))
  )
    return undefined;
  if (
    !a.holder &&
    a.active &&
    a.observations &&
    before.cause === "stable observations" &&
    a.contentHashCaller?.includes("/projection/whole-file-decision.ts:") &&
    b.snapshotStage === "capture" &&
    b.savedEntry === file &&
    b.savedFileAt !== undefined &&
    current < b.savedFileAt &&
    after.cause === "read the claimed native file under its exclusive lock"
  )
    return "independently-hashed-the-locked-rollback-copy-after-an-unlocked-output-comparison";
  if (
    a.holder &&
    a.unit === b.unit &&
    a.closure === b.closure &&
    a.port !== undefined &&
    a.port === b.port &&
    a.snapshot &&
    a.snapshot !== b.snapshot &&
    a.snapshotClaim &&
    a.snapshotClaim !== b.snapshotClaim &&
    a.snapshotStage === "capture" &&
    a.snapshotEntry === file &&
    a.savedEntry === file &&
    a.savedFileAt !== undefined &&
    initial < a.savedFileAt &&
    a.savedFileAt < current &&
    before.cause ===
      "live publication axm.publish.capture-rollback-preimage in axm.publish.snapshot" &&
    b.snapshotStage === "recheck" &&
    after.cause === "axm.publish.read-locked-mcp-config"
  )
    return "rechecked-the-original-native-rollback-copy-against-the-current-locked-file";
  return undefined;
};

/** One parse or hash per independently admitted file set, including a tree's framed stream.
 * Rehashing one returned buffer or reusing any stale member is still unexplained. */
export const matchedDerivedInput = (
  prior: FirstWorkRow,
  row: FirstWorkRow,
  reads: ReadonlyMap<number, NativePayloadWitness>,
  verified?: { readonly native: readonly FirstWorkRow[]; readonly ordinal: number },
) => {
  if (
    (row.kind !== "parse" && row.kind !== "hash") ||
    prior.kind !== row.kind ||
    prior.operation !== row.operation
  )
    return undefined;
  const before = selectedPayloads(prior, reads);
  const after = selectedPayloads(row, reads);
  if (
    row.kind === "hash" &&
    before?.length === 1 &&
    after?.length === 1 &&
    !prior.context.holder &&
    !before[0]?.holder &&
    prior.sources[0]?.endsWith("#rules-region") &&
    row.context.holder &&
    after[0]?.holder &&
    row.context.snapshot &&
    after[0]?.cause ===
      "live publication axm.publish.capture-rollback-preimage in axm.publish.snapshot" &&
    after[0]?.target.endsWith("/src/RULE.md") &&
    after[0]?.target !== before[0]?.target &&
    (before[0]?.ordinal ?? Infinity) < (after[0]?.ordinal ?? -Infinity) &&
    before[0]?.outcome === "present" &&
    after[0]?.outcome === "present"
  )
    return "hashed-the-projected-region-and-the-independently-read-Rule-rollback-preimage";
  // A canonical package accepted for planning must be selected again at entry to
  // its real transaction. Require native document reads from the same candidate
  // admission and a new directory plus the complete file set after that gate.
  if (
    before?.length &&
    row.kind === "hash" &&
    !prior.context.holder &&
    row.context.holder &&
    row.context.unit &&
    row.context.closure === row.context.unit &&
    prior.context.treeOperand &&
    row.context.treeOperand === prior.context.treeOperand &&
    canonicalPackageListed(prior, before, reads, -Infinity) &&
    before.every((r) => !r.holder && r.target.startsWith("<workspace>/"))
  ) {
    const heldFiles =
      after ??
      (verified &&
        selectedPayloads(row, reads, (file) =>
          confirmedRetainedPayload(file, row, verified.ordinal, verified.native),
        ));
    if (
      !heldFiles?.some((r) => r.scope?.id === row.context.scope) ||
      before.length !== heldFiles.length ||
      heldFiles.some(
        (r, i) =>
          before[i]?.target !== r.target ||
          r.ordinal === before[i]?.ordinal ||
          !r.holder ||
          r.unit !== row.context.unit ||
          r.closure !== row.context.closure,
      )
    )
      return undefined;
    const start = Math.max(...before.map((r) => r.ordinal ?? Infinity));
    const end = Math.min(...heldFiles.map((r) => r.ordinal ?? -Infinity));
    const admitted = new Map<string, Map<string, number>>();
    for (const [ordinal, r] of reads) {
      if (
        ordinal <= start ||
        ordinal >= end ||
        !r.admission ||
        !r.holder ||
        r.unexplained ||
        r.cause !== "axm.candidate.admission" ||
        r.outcome !== "present" ||
        !/readFile(?:Sync)?$/u.test(r.operation) ||
        (r.target !== "<workspace>/axm.json" && r.target !== "<workspace>/axm.lock")
      )
        continue;
      const documents = admitted.get(r.admission) ?? new Map();
      documents.set(r.target, ordinal);
      admitted.set(r.admission, documents);
    }
    if (
      [...admitted.values()].some(
        (documents) =>
          documents.size === 2 &&
          canonicalPackageListed(row, heldFiles, reads, Math.max(...documents.values())),
      )
    )
      return "reselected-the-complete-canonical-tree-after-workspace-candidate-admission";
  }
  if (
    !before ||
    !after ||
    before.length !== after.length ||
    after.some(
      (read, i) => before[i]?.target !== read.target || before[i]?.ordinal === read.ordinal,
    )
  )
    return undefined;
  if (row.kind === "hash" && before.length === 1 && before[0] && after[0]) {
    const copied = copiedFileComparison(prior, row, before[0], after[0]);
    if (copied) return copied;
  }
  const verification = after[0]?.materialGate;
  const initialAdmission = before[0]?.materialGate;
  // The advisory hash can be computed while planning, before the admitted
  // candidate independently reads the same complete Hook for its outcome.
  const planned =
    !prior.context.holder && before.every((r) => !r.holder && r.outcome === "present");
  const start = Math.max(...before.map((r) => r.ordinal ?? Infinity));
  const end = Math.min(...after.map((r) => r.ordinal ?? -Infinity));
  const admission =
    initialAdmission ??
    (planned && verification
      ? [...reads.values()].find(
          (r) =>
            r.holder &&
            !r.unexplained &&
            r.materialGate?.name === "axm.candidate.admission" &&
            r.materialGate.candidate === verification.candidate &&
            r.ordinal !== undefined &&
            start < r.ordinal &&
            r.ordinal < end &&
            r.target === before[0]?.target &&
            r.outcome === "present",
        )?.materialGate
      : undefined);
  const admittedFiles =
    admission &&
    (initialAdmission
      ? before
      : before.map((initial) =>
          [...reads.values()].find(
            (r) =>
              r.holder &&
              !r.unexplained &&
              r.materialGate?.id === admission.id &&
              r.ordinal !== undefined &&
              r.ordinal > start &&
              r.ordinal < end &&
              r.target === initial.target &&
              /readFile(?:Sync)?$/u.test(r.operation),
          ),
        ));
  if (
    row.kind === "hash" &&
    prior.context.treeOperand &&
    row.context.treeOperand === prior.context.treeOperand &&
    (prior.context.holder || planned) &&
    row.context.holder &&
    prior.context.scope !== row.context.scope &&
    admission?.name === "axm.candidate.admission" &&
    verification?.name === "axm.verify.configured-agent-outcomes" &&
    admission.id !== verification.id &&
    admission.candidate === verification.candidate &&
    after.some((r) => r.target.endsWith("/hook.json")) &&
    Math.min(...after.map((r) => r.ordinal ?? -Infinity)) >
      Math.max(...before.map((r) => r.ordinal ?? Infinity)) &&
    admittedFiles?.every(
      (r) => r !== undefined && r.materialGate?.id === admission.id && r.outcome === "present",
    ) &&
    after.every((r) => r.materialGate?.id === verification.id && r.outcome === "present")
  ) {
    // The distinct output predicate rechecked a consumer of this package as well as the
    // current canonical bytes. An extra digest of either already returned input adds no evidence.
    const observed = new Set<string>();
    for (const r of reads.values()) {
      if (
        !r.unexplained &&
        r.materialGate?.id === admission.id &&
        r.outcome === "present" &&
        /readFile(?:Sync)?$/u.test(r.operation) &&
        /^<workspace>\/\.[^/]+\/settings\.json$/u.test(r.target)
      )
        observed.add(r.target);
    }
    for (const r of reads.values()) {
      if (
        !r.unexplained &&
        r.outcome === "present" &&
        r.materialGate?.id === verification.id &&
        /readFile(?:Sync)?$/u.test(r.operation) &&
        observed.has(r.target)
      )
        return "verified-the-current-Hook-package-and-its-native-consumer-after-candidate-admission";
    }
  }
  const cause = after[0]?.cause;
  if (!cause || !after.every((read) => read.cause === cause)) return undefined;
  if (
    row.kind === "hash" &&
    row.context.sourceReads &&
    prior.context.sourceReads &&
    prior.context.owner === "Hook.readBeforeFixture" &&
    row.context.owner === "Hook.verifyAfterFixture" &&
    row.context.candidate &&
    row.context.unit &&
    row.context.unit === prior.context.unit &&
    row.context.treeOperand &&
    row.context.treeOperand === prior.context.treeOperand &&
    row.context.completedHookChildren !== undefined &&
    prior.context.completedHookChildren !== undefined &&
    row.context.completedHookChildren > prior.context.completedHookChildren &&
    before.every((read) => !read.holder && read.cause === "Hook fixture input") &&
    after.every(
      (read) =>
        !read.holder &&
        read.outcome === "present" &&
        read.treeOperand === row.context.treeOperand &&
        read.cause === "completed Hook child requires current package content",
    )
  )
    return "rehashed-current-package-after-its-fixture-children-exited";
  if (
    row.kind === "hash" &&
    row.context.sourceReads &&
    prior.context.sourceReads &&
    prior.context.owner === "Hook.confirmExportSource" &&
    row.context.owner === "Hook.admitExportSource" &&
    row.context.unit &&
    row.context.candidate &&
    prior.context.candidate === row.context.candidate &&
    row.context.treeOperand &&
    row.context.treeOperand === prior.context.treeOperand &&
    before.every((read) => !read.holder && read.cause === "Hook.confirmExportSource") &&
    after.every(
      (read) =>
        read.holder &&
        read.cause === "Hook.admitExportSource" &&
        read.outcome === "present" &&
        read.treeOperand === row.context.treeOperand,
    )
  )
    return "confirmed-the-prepared-export-against-the-current-locked-Hook-package";
  if (
    row.kind === "hash" &&
    prior.context.candidate &&
    row.context.candidate &&
    prior.context.candidateStage === "axm.candidate.review-preimage" &&
    row.context.candidateStage === "axm.candidate.seal" &&
    cause === "axm.candidate.seal"
  ) {
    const phase = before[0]?.materialReview?.owner;
    const belongsTo = (read: NativePayloadWitness, stage: string) =>
      !read.holder && read.materialReview?.owner === phase && read.materialReview?.stage === stage;
    if (
      phase &&
      before.every(
        (r) =>
          r.cause === "axm.candidate.review-preimage" &&
          belongsTo(r, "axm.candidate.review-preimage"),
      ) &&
      after.every((r) => belongsTo(r, "axm.candidate.seal"))
    ) {
      const first = before.reduce((n, r) => Math.max(n, r.ordinal ?? Infinity), -Infinity) + 1;
      const end = after.reduce((n, r) => Math.min(n, r.ordinal ?? -Infinity), Infinity);
      for (let ordinal = first; ordinal < end; ordinal++) {
        const read = reads.get(ordinal);
        if (
          read &&
          !read.unexplained &&
          belongsTo(read, "executionExposureRisks") &&
          /readFile(?:Sync)?$/u.test(read.operation) &&
          before.some((r) => r.target === read.target)
        )
          return "derived-from-reselected-material-after-execution-review";
      }
    }
  }
  // Each source in the live review must lie inside its own candidate capture and
  // later seal. This admits a newly streamed tree hash, never a replay of a
  // saved buffer, a second calculation during one review, or an unrelated seal.
  const reviewOwner = after[0]?.materialReview?.owner;
  if (
    reviewOwner &&
    row.kind === "hash" &&
    row.context.sourceReads &&
    prior.context.sourceReads &&
    row.context.freshBoundary === "live-source" &&
    row.context.scope !== prior.context.scope &&
    before.every((r) => !r.holder && !r.materialReview) &&
    after.every(
      (r) =>
        !r.holder &&
        r.materialReview?.owner === reviewOwner &&
        r.materialReview.stage === "executionExposureRisks",
    )
  ) {
    const captured = new Map<string, number>();
    const sealed = new Map<string, number>();
    for (const [ordinal, read] of reads) {
      if (
        read.unexplained ||
        read.holder ||
        read.materialReview?.owner !== reviewOwner ||
        !/readFile(?:Sync)?$/u.test(read.operation)
      )
        continue;
      if (
        read.materialReview.stage === "axm.candidate.review-preimage" &&
        read.cause === read.materialReview.stage
      )
        captured.set(read.target, ordinal);
      if (
        read.materialReview.stage === "axm.candidate.seal" &&
        read.cause === read.materialReview.stage
      )
        sealed.set(read.target, ordinal);
    }
    // A private Registry package is not part of the workspace candidate's own
    // fingerprint. Verify its extracted root and every new file read, plus the
    // workspace configuration and lock the review actually consumed and sealed.
    const root = prior.context.treeOperand;
    if (
      root &&
      root === row.context.treeOperand &&
      after.every((r) => r.outcome === "present" && r.treeOperand === root)
    ) {
      const first = Math.max(...before.map((r) => r.ordinal ?? Infinity));
      const last = Math.max(...after.map((r) => r.ordinal ?? Infinity));
      const listing = [...reads.values()].find(
        (r) =>
          r.treeRoot &&
          r.treeOperand === root &&
          r.scope?.id === prior.context.scope &&
          !r.unexplained &&
          r.extractedDirectory?.state === "written" &&
          r.extractedDirectory.root === r.target,
      );
      const authority = ["<workspace>/axm.json", "<workspace>/axm.lock"].every((file) => {
        const capture = captured.get(file);
        const seal = sealed.get(file);
        return (
          capture !== undefined &&
          seal !== undefined &&
          first < capture &&
          last < seal &&
          [...reads.values()].some(
            (r) =>
              r.target === file &&
              r.outcome === "present" &&
              !r.unexplained &&
              r.materialReview?.owner === reviewOwner &&
              r.materialReview.stage === "executionExposureRisks" &&
              r.ordinal !== undefined &&
              capture < r.ordinal &&
              r.ordinal < last,
          )
        );
      });
      if (
        listing &&
        authority &&
        before.every((r) => r.target.startsWith(listing.target + "/") && r.outcome === "present") &&
        [...reads.values()].some(
          (r) =>
            r.target === listing.target &&
            r.treeRoot &&
            r.treeOperand === root &&
            r.scope?.id === row.context.scope &&
            !r.unexplained &&
            r.extractedDirectory?.state === "written" &&
            r.extractedDirectory.root === listing.target &&
            r.materialReview?.owner === reviewOwner,
        )
      )
        return "reviewed-the-current-extracted-Registry-package-between-the-selected-workspace-preimage-and-seal";
    }
    if (
      after.every((read, i) => {
        const start = before[i]?.ordinal;
        const current = read.ordinal;
        const capture = captured.get(read.target);
        const seal = sealed.get(read.target);
        return (
          start !== undefined &&
          capture !== undefined &&
          current !== undefined &&
          seal !== undefined &&
          start < capture &&
          capture < current &&
          current < seal
        );
      })
    )
      return "derived-from-streamed-execution-review-with-confirmed-preimages";
  }
  if (
    row.kind === "hash" &&
    row.context.sourceReads &&
    prior.context.sourceReads &&
    prior.context.freshBoundary === "live-source" &&
    !prior.context.holder &&
    row.context.holder &&
    row.context.treeOperand &&
    row.context.treeOperand === prior.context.treeOperand &&
    before.every((r) => r.materialReview?.stage === "executionExposureRisks") &&
    after.every((r) => r.cause === "Hook.confirmConfigurationInput" && r.unit && r.closure)
  )
    return "derived-from-locked-Hook-configuration-comparison";
  if (
    before.every((r) => !r.holder) &&
    after.every((r) => r.holder) &&
    (cause === "axm.candidate.admission" ||
      cause === "axm.candidate.pre-gate" ||
      cause.startsWith("live publication axm.publish.") ||
      cause === "axm.publish.verify-before-quarantine")
  )
    return "derived-from-current-transaction-input";
  if (
    cause === "axm.candidate.admission" ||
    cause === "axm.candidate.pre-gate" ||
    cause === "SyncWorkspace.verifyPreflight" ||
    cause === "revalidate selected publication before upload" ||
    cause === "KnowledgeCorpus.confirm" ||
    cause === "Hook.confirmExportSource"
  )
    return "derived-from-fresh-" + cause;
  if (after.every((r) => r.holder) && cause.includes("axm.publish.patch-base"))
    return "derived-from-locked-patch-base";
  return undefined;
};

/** Both stable consumers actually selected this file. Its preimage and final seal
 * physically enclosed the second consumer under one candidate preparation. */
export const reviewedFileSelections = (payloads: ReadonlyArray<NativePayloadWitness>) => {
  const reads = new Map<string, NativePayloadWitness[]>();
  for (const read of payloads) {
    if (/readFile(?:Sync)?$/u.test(read.operation)) {
      const selected = reads.get(read.target);
      if (selected) selected.push(read);
      else reads.set(read.target, [read]);
    }
  }
  const windows = new Map<string, number>();
  const key = (file: string, first: number, second: number) =>
    JSON.stringify([file, first, second]);
  for (const [file, selected] of reads) {
    let completed = 0;
    for (const [index, initial] of selected.entries()) {
      const priorCount = completed;
      if (initial.outcome === "present") completed++;
      if (!initial.scope || initial.materialReview || !initial.ordinal) continue;
      const before = selected[index + 1],
        review = selected[index + 2],
        seal = selected[index + 3];
      const owner = before?.materialReview?.owner;
      if (
        !owner ||
        before?.materialReview?.stage !== "axm.candidate.review-preimage" ||
        review?.materialReview?.stage !== "executionExposureRisks" ||
        review.materialReview.owner !== owner ||
        seal?.materialReview?.stage !== "axm.candidate.seal" ||
        seal.materialReview.owner !== owner ||
        !before.ordinal ||
        !review.ordinal ||
        !seal.ordinal ||
        !(
          initial.ordinal < before.ordinal &&
          before.ordinal < review.ordinal &&
          review.ordinal < seal.ordinal
        ) ||
        !review.scope ||
        initial.scope.id === review.scope.id ||
        before.scope ||
        seal.scope ||
        [initial, before, review, seal].some(
          (r) => r.unexplained || r.holder || r.outcome !== "present",
        )
      )
        continue;
      windows.set(key(file, initial.scope.id, review.scope.id), priorCount);
    }
  }
  const used = new Set<string>();
  return (prior: FirstWorkRow, current: FirstWorkRow) => {
    const a = prior.context,
      b = current.context;
    if (
      prior.kind !== "metadata" ||
      current.kind !== "metadata" ||
      !/(?:^|\.)(?:stat|lstat|access|realpath)$/iu.test(current.operation) ||
      prior.operation !== current.operation ||
      prior.options !== current.options ||
      prior.result !== current.result ||
      prior.input !== current.input ||
      prior.sources.length !== 1 ||
      current.sources.length !== 1 ||
      prior.sources[0] !== prior.input ||
      current.sources[0] !== current.input ||
      a.holder ||
      b.holder ||
      !a.active ||
      !b.active ||
      !a.observations ||
      !b.observations ||
      a.scope === undefined ||
      b.scope === undefined ||
      a.freshBoundary ||
      b.freshBoundary !== "live-source" ||
      a.nativeStatus !== "success" ||
      b.nativeStatus !== "success" ||
      a.byteReads === undefined ||
      b.byteReads === undefined
    )
      return false;
    const window = key(current.input, a.scope, b.scope);
    const first = windows.get(window);
    if (
      first === undefined ||
      a.byteReads < first ||
      a.byteReads > first + 1 ||
      b.byteReads < first + 2 ||
      b.byteReads > first + 3
    )
      return false;
    const obligation = JSON.stringify([window, current.operation, current.options]);
    if (used.has(obligation)) return false;
    used.add(obligation);
    return true;
  };
};
