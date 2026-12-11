import { confirmedTemporaryLinkChecks } from "./workspace-observation-temporary-links.js";
import {
  acquiredCopySelections,
  confirmedCopyRoots,
} from "./workspace-observation-acquired-copy.js";
import {
  fileLockRouteChecks,
  lockedReceiptLookups,
  journaledPublicationRoutes,
} from "./workspace-observation-file-locks.js";
import {
  confirmedCandidateAdmissions,
  observeMaterialEntries,
} from "./workspace-observation-candidate-admissions.js";
import {
  confirmedInsertionWrites,
  documentReceiptSelections,
  receiptVersionsAcrossDocumentPublication,
  documentPublicationReadbacks,
} from "./workspace-observation-insertion-writes.js";
import {
  confirmedCreationParents,
  publishedParentAdmissions,
  confirmedDirectoryListings,
  grantedChildSelections,
} from "./workspace-observation-directory-publication.js";
import { retirementRouteChecks } from "./workspace-observation-retirements.js";
import { markerVersionFences } from "./workspace-observation-markers.js";
import {
  newClaimRequiredLookup,
  nominatedMutationRoutes,
  journaledFileRechecks,
  heldClaimPreimageChecks,
} from "./workspace-observation-claim-grants.js";
import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";
import {
  nativeSkillWorkEvidence,
  publishedLinkAdmissions,
  groupedSkillPlacements,
} from "./workspace-observation-skill-verification.js";
import {
  confirmedAuthoredRootNamespace,
  changedRootEntryChecks,
} from "./workspace-observation-layout.js";
import {
  claimedDocumentCopies,
  materializationDocumentChecks,
} from "./workspace-observation-document-use.js";
import {
  matchedDerivedInput,
  publishedPackageVerification,
  treeFollowingProjection,
  readPhysicalTree,
  reviewedFileSelections,
  type NativePayloadWitness,
} from "./workspace-observation-derived-inputs.js";
/** Independent native execution in the ordinary consumer of the source CLI. */
import { Hash, createHash, createHmac, hash as hashBytes, randomBytes } from "node:crypto";
import { isArrayBufferView } from "node:util/types";

export interface FirstWorkRow {
  readonly kind: "metadata" | "parse" | "hash" | "fetch" | "git";
  readonly operation: string;
  readonly input: string;
  readonly sources: readonly string[];
  readonly options: string;
  readonly result: string;
  readonly context: FirstWorkContext;
  count: number;
  readonly ordinals?: readonly number[] | undefined;
}

// Capture the original ports before the preload instruments native hashes. A salted parallel
// stream is independent of product algorithm, digest encoding and update chunk boundaries.
const nativeCreateHash = createHash;
const nativeUpdate = Hash.prototype.update;
const nativeCopy = Hash.prototype.copy;
const nativeDigest = Hash.prototype.digest;
export const selectedCallSites = (stack: string) =>
  stack.split("\n").flatMap((line) => {
    const site = /(?:\/)((?:packages|apps|benchmarks)\/[^)\s]+:\d+:\d+)/u.exec(line)?.[1];
    return site && !site.startsWith("benchmarks/workspace-observation-") ? [site] : [];
  });
export const nativeCallSites = () => {
  if (process.env["AXM_WORKSPACE_WORK_DETAIL"] !== "1") return undefined;
  const limit = Error.stackTraceLimit;
  try {
    Error.stackTraceLimit = 40;
    const stack = new Error().stack ?? "";
    const product = selectedCallSites(stack);
    if (product.length) return product.slice(0, 6).join(" ");
    // For Bun/node builtins or adopted libraries, keep only public module names/offsets.
    return stack
      .split("\n")
      .flatMap((line) => {
        const hit =
          /(?:\/)(benchmarks\/[^():\s]+:\d+:\d+|node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(?:@[\w-]+\/)?[\w.-]+\/[^():\s]+:\d+:\d+)/u.exec(
            line,
          )?.[1];
        return hit ? [hit.replace(/^.*?node_modules\/(?!\.pnpm)/u, "module/")] : [];
      })
      .slice(0, 13)
      .join(" ");
  } finally {
    Error.stackTraceLimit = limit;
  }
};

type Bytes = string | Uint8Array;
const bytesOf = (value: unknown): Bytes | undefined =>
  typeof value === "string"
    ? value
    : isArrayBufferView(value)
      ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      : undefined;

/** The key stays in the process. No native text, configuration value, digest, remote or credential is emitted. */
export const makeFirstWorkRecorder = (
  context: () => FirstWorkContext | undefined,
  completedPayloads?: () => number,
  selectedTextSource?: () => string | undefined,
) => {
  const secret = randomBytes(32);
  const identity = (value: Bytes) =>
    createHmac("sha256", secret).update(value).digest("hex").slice(0, 24);
  const rows = new Map<string, FirstWorkRow & { ordinals: number[] }>();
  let nextOrdinal = 0;
  let lastTreeDigest: { readonly hex: string; readonly ordinal: number } | undefined;
  const sources = new Map<string, Set<string>>();
  const sourceReads = new Map<string, number>();
  // Node may return a Buffer or an unmodified view on the same backing storage.
  // Select the original acquisition, including an observed by-value copy made
  // by the public observation port. A later equal read does not relabel it.
  interface BufferSource {
    readonly source: string;
    readonly id: string;
    readonly ordinal: number;
  }
  const returned = new WeakMap<ArrayBufferLike, Map<string, BufferSource>>();
  const viewKey = (bytes: Uint8Array) => bytes.byteOffset + ":" + bytes.byteLength;
  const originalBuffer = (bytes: Uint8Array) => returned.get(bytes.buffer)?.get(viewKey(bytes));
  const registerBuffer = (bytes: Uint8Array, source: BufferSource) => {
    let registered = returned.get(bytes.buffer);
    if (!registered) {
      registered = new Map();
      returned.set(bytes.buffer, registered);
    }
    registered.set(viewKey(bytes), source);
  };
  const copyBuffer = (from: Uint8Array, to: Uint8Array) => {
    const witness = originalBuffer(from);
    if (witness && from.byteLength === to.byteLength) registerBuffer(to, witness);
  };
  const sizes = new Set<number>();
  type Archive = NonNullable<FirstWorkContext["archiveRead"]>;
  const archives = new Map<string, Archive | false>();
  const hashedArchiveInputs = new WeakMap<ArrayBufferLike, Map<string, Archive>>();
  let archiveIndex = 0;
  const openArchive = (source: string, stage: string) => {
    const hmac = createHmac("sha256", secret);
    let length = 0;
    return {
      update: (chunk: Uint8Array) => {
        hmac.update(chunk);
        length += chunk.byteLength;
      },
      finish: () => {
        const id = hmac.digest("hex").slice(0, 24);
        const prior = archives.get(id);
        sizes.add(length);
        archives.set(
          id,
          prior === false || (prior && prior.source !== source)
            ? false
            : { source, stage, read: ++archiveIndex },
        );
      },
    };
  };
  const reads = new Map<string, { count: number; ordinal: number | undefined }>();
  const directories = new Map<string, number>();
  const phaseListings = new Set<string>();
  const listed = (name: string, at = context()) => {
    directories.set(name, (directories.get(name) ?? 0) + 1);
    if (at?.scope !== undefined) phaseListings.add(JSON.stringify([at.scope, name]));
  };
  const hashDeclarations = new WeakMap<object, { algorithm: string; site: string | undefined }>();
  const hashCreated = (hash: object, algorithm: string) =>
    hashDeclarations.set(hash, { algorithm, site: nativeCallSites() });
  const streams = new WeakMap<
    object,
    {
      raw: Hash;
      sources: Set<string>;
      sites: Set<string>;
      updates: number;
      selected: Map<string, number>;
      archiveRead?: Archive | undefined;
      sourceRead?: number | undefined;
      framedDigest?: number | undefined;
    }
  >();
  const stream = (hash: object) => {
    const prior = streams.get(hash);
    if (prior) return prior;
    const fresh = {
      raw: nativeCreateHash("sha256"),
      sources: new Set<string>(),
      sites: new Set<string>(),
      updates: 0,
      selected: new Map<string, number>(),
      archiveRead: undefined,
      sourceRead: undefined,
      framedDigest: undefined,
    };
    Reflect.apply(nativeUpdate, fresh.raw, [secret]);
    streams.set(hash, fresh);
    return fresh;
  };
  const record = (
    kind: FirstWorkRow["kind"],
    operation: string,
    input: string,
    options: string,
    result: string,
    names: readonly string[],
    at = context(),
  ) => {
    if (at === undefined) return;
    const key = JSON.stringify([kind, operation, input, options, result, names, at]);
    const previous = rows.get(key);
    const ordinal = nextOrdinal++;
    if (previous) {
      previous.count++;
      previous.ordinals?.push(ordinal);
    } else
      rows.set(key, {
        kind,
        operation,
        input,
        options,
        result,
        sources: names,
        context: at,
        count: 1,
        ordinals: [ordinal],
      });
    return ordinal;
  };
  const remember = (path: string, bytes: Bytes, ordinal?: number) => {
    sizes.add(Buffer.byteLength(bytes));
    const id = identity(bytes);
    const key = JSON.stringify([id, path]);
    if (ordinal !== undefined) sourceReads.set(key, ordinal);
    else sourceReads.delete(key);
    const known = sources.get(id);
    if (known) known.add(path);
    else sources.set(id, new Set([path]));
  };
  const material = (path: string, value: unknown, ordinal?: number) => {
    const bytes = bytesOf(value);
    if (bytes === undefined) return;
    reads.set(path, { count: (reads.get(path)?.count ?? 0) + 1, ordinal });
    remember(path, bytes, ordinal);
    if (ordinal !== undefined && bytes instanceof Uint8Array)
      registerBuffer(bytes, { source: path, id: identity(bytes), ordinal });
    // YAML readers receive the exact interior of authored Markdown frontmatter.
    const text = typeof bytes === "string" ? bytes : Buffer.from(bytes).toString("utf8");
    // A complete managed Rule body is the exact native byte range consumed by a
    // projection digest. Ambiguous, nested or unbalanced fences produce no witness.
    if (path.endsWith(".md") && text.includes("<!-- axm:rules -->")) {
      const fences = [...text.matchAll(/^<!-- (\/?axm:rules) -->[^\S\r\n]*(?:\r?\n|$)/gmu)];
      const [start, end] = fences;
      if (
        fences.length === 2 &&
        start?.[1] === "axm:rules" &&
        end?.[1] === "/axm:rules" &&
        start.index !== undefined &&
        end.index !== undefined
      ) {
        remember(
          path + "#rules-region",
          text.slice(start.index + start[0].length, end.index),
          ordinal,
        );
      }
    }
    if (path.endsWith(".md") && text.startsWith("---")) {
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(text)?.[1];
      if (frontmatter !== undefined) {
        remember(path + "#frontmatter", frontmatter, ordinal);
        remember(path + "#frontmatter", frontmatter + "\n", ordinal);
      }
    }
  };
  const nativeInput = (id: string) => {
    const names = sources.get(id);
    if (names?.size !== 1) return undefined;
    return sourceReads.get(JSON.stringify([id, names.values().next().value]));
  };
  const parser = (grammar: string, raw: unknown, options: string, result: string) => {
    if (typeof raw !== "string" || !sizes.has(Buffer.byteLength(raw))) return;
    const id = identity(raw);
    const matches = sources.get(id);
    const at = context();
    if (matches && at)
      record("parse", grammar, id, options, result, [...matches].sort(), {
        ...at,
        sourceRead: nativeInput(id),
        sites: nativeCallSites(),
      });
  };
  const metadata = (
    method: string,
    name: string,
    option: string,
    answer: string,
    at: FirstWorkContext,
  ) =>
    record("metadata", method, name, option, identity(answer), [name], {
      ...at,
      byteReads: reads.get(name)?.count ?? 0,
      lastFileRead: reads.get(name)?.ordinal,
      directoryReads: directories.get(name) ?? 0,
      ...(at.owner === "Workspace.validateAuthoredRoot" &&
      at.scope !== undefined &&
      /^<workspace>\/[^/]+$/u.test(name)
        ? { parentListedInPhase: phaseListings.has(JSON.stringify([at.scope, "<workspace>/"])) }
        : {}),
    });
  // Recognize the candidate wire frame from the actual updates to one native hash.
  // Retain strings only until digest; receipts contain opaque identities.
  const candidateFrames = new WeakMap<object, string[]>();
  // Candidate materials use a decimal byte length, one part and a NUL, repeated.
  // Independently hash the actual native updates, retaining only streaming state.
  const materialFrames = new WeakMap<
    object,
    { hash: Hash; bytes: number; files: number; entries: ReturnType<typeof observeMaterialEntries> }
  >();
  const frameSize = (part: Bytes) =>
    typeof part === "string" && /^(?:0|[1-9]\d*)\0$/u.test(part)
      ? Number(part.slice(0, -1))
      : undefined;
  const hashInput = (hash: object, data: unknown, encoding: unknown) => {
    const bytes =
      typeof data === "string" && typeof encoding === "string" && Buffer.isEncoding(encoding)
        ? Buffer.from(data, encoding)
        : bytesOf(data);
    if (bytes === undefined) return;
    const input = stream(hash);
    Reflect.apply(nativeUpdate, input.raw, [bytes]);
    input.updates++;
    if (
      input.updates === 1 &&
      frameSize(bytes) !== undefined &&
      hashDeclarations.get(hash)?.algorithm === "sha256"
    ) {
      const stage = context()?.candidateStage;
      if (stage === "axm.candidate.seal" || stage === "axm.candidate.admission")
        materialFrames.set(hash, {
          hash: nativeCreateHash("sha256"),
          bytes: 0,
          files: 0,
          entries: observeMaterialEntries(),
        });
    }
    const framing = materialFrames.get(hash);
    if (framing) {
      const position = input.updates % 3;
      const size = position === 1 ? frameSize(bytes) : undefined;
      if (size !== undefined) framing.bytes = size;
      else if (position === 2 && Buffer.byteLength(bytes) === framing.bytes) {
        framing.entries.part(bytes);
        if (bytes instanceof Uint8Array) framing.files++;
      } else if (position !== 0 || bytes !== "\0") materialFrames.delete(hash);
      Reflect.apply(nativeUpdate, framing.hash, [bytes]);
    }
    if (
      input.updates === 1 &&
      typeof bytes === "string" &&
      bytes.startsWith('{"name":') &&
      bytes.includes(',"jobs":[')
    )
      candidateFrames.set(hash, [bytes]);
    else {
      const frame = candidateFrames.get(hash);
      if (
        frame &&
        typeof bytes === "string" &&
        ((frame.length === 1 && bytes === "\0") ||
          ((frame.length === 2 || frame.length === 4) && /^[a-f0-9]{64}$/u.test(bytes)) ||
          (frame.length === 3 && bytes === "\0observed-input\0"))
      )
        frame.push(bytes);
      else candidateFrames.delete(hash);
    }
    input.framedDigest =
      input.updates === 1 &&
      lastTreeDigest &&
      typeof bytes === "string" &&
      bytes === lastTreeDigest.hex
        ? lastTreeDigest.ordinal
        : undefined;
    input.sourceRead = undefined;
    input.archiveRead = undefined;
    const origin = nativeCallSites();
    if (origin?.startsWith("packages/") || origin?.startsWith("apps/"))
      input.sites.add(origin.split(" ").slice(0, 2).join(" "));
    if (!sizes.has(Buffer.byteLength(bytes))) return;
    const id = identity(bytes);
    const physical =
      typeof data === "string" || typeof bytes === "string" ? undefined : originalBuffer(bytes);
    const matched = physical?.id === id ? physical : undefined;
    // Equal text can come from several files. A selected region narrows it only
    // when the recorder saw that exact range in the returned native document.
    const names = sources.get(id);
    const selected =
      typeof data === "string" && names && names.size > 1 ? selectedTextSource?.() : undefined;
    const selectedRead =
      selected && names?.has(selected)
        ? sourceReads.get(JSON.stringify([id, selected]))
        : undefined;
    const ordinal = selectedRead ?? (typeof data === "string" ? nativeInput(id) : matched?.ordinal);
    if (input.updates === 1) {
      input.sourceRead = ordinal;
      const archive = archives.get(id);
      if (archive && bytes instanceof Uint8Array) {
        let seen = hashedArchiveInputs.get(bytes.buffer);
        if (!seen) {
          seen = new Map();
          hashedArchiveInputs.set(bytes.buffer, seen);
        }
        const key = viewKey(bytes) + ":" + id;
        const original = seen.get(key) ?? archive;
        seen.set(key, original);
        input.archiveRead = original;
      }
    }
    for (const name of matched
      ? [matched.source]
      : selected && selectedRead !== undefined
        ? [selected]
        : (names ?? [])) {
      input.sources.add(name);
      if (ordinal !== undefined) {
        const previous = input.selected.get(name);
        input.selected.set(name, previous === undefined || previous === ordinal ? ordinal : -1);
      }
    }
  };
  const hashCopy = (prior: object, copy: object) => {
    const input = stream(prior);
    const declared = hashDeclarations.get(prior);
    if (declared) hashDeclarations.set(copy, declared);
    streams.set(copy, {
      raw: Reflect.apply(nativeCopy, input.raw, []),
      sources: new Set(input.sources),
      sites: new Set(input.sites),
      updates: input.updates,
      selected: new Map(input.selected),
      archiveRead: input.archiveRead,
      sourceRead: input.sourceRead,
      framedDigest: input.framedDigest,
    });
  };
  const digest = (hash: object, value: unknown, encoding: unknown) => {
    const bytes =
      typeof value === "string" && typeof encoding === "string" && Buffer.isEncoding(encoding)
        ? Buffer.from(value, encoding)
        : bytesOf(value);
    const at = context();
    if (bytes === undefined || !at) return;
    const input = stream(hash);
    const raw: string = Reflect.apply(nativeDigest, input.raw, ["hex"]);
    const framing = materialFrames.get(hash);
    materialFrames.delete(hash);
    const materialFileParts =
      framing &&
      input.updates % 3 === 0 &&
      encoding === "hex" &&
      Reflect.apply(nativeDigest, framing.hash, ["hex"]) === value
        ? framing.files
        : undefined;
    const frame = candidateFrames.get(hash);
    candidateFrames.delete(hash);
    const fingerprint = frame?.[2],
      domain = frame?.[4];
    const candidateFrame =
      at.candidateStage === "axm.candidate.seal" &&
      typeof value === "string" &&
      encoding === "hex" &&
      fingerprint &&
      frame &&
      (frame.length === 3 || frame.length === 5) &&
      hashDeclarations.get(hash)?.algorithm === "sha256" &&
      hashBytes("sha256", frame.join(""), "hex") === value
        ? {
            id: hashBytes("sha256", value, "hex").slice(0, 24),
            materials: identity(Buffer.from(fingerprint, "hex")),
            ...(domain ? { domain: identity(Buffer.from(domain, "hex")) } : {}),
          }
        : undefined;
    const ordinal = record(
      "hash",
      "Hash.digest",
      raw.slice(0, 24),
      hashDeclarations.get(hash)?.algorithm ?? "",
      identity(bytes),
      [...input.sources].sort(),
      {
        ...at,
        candidateFrame,
        materialFileParts,
        materialEntries: materialFileParts === undefined ? undefined : framing?.entries.complete(),
        sourceRead: input.sourceRead,
        framedDigest: input.framedDigest,
        selectedThrough: at.treeOperand ? completedPayloads?.() : undefined,
        archiveRead: input.archiveRead,
        ...(input.updates > 1 &&
        input.sources.size > 0 &&
        input.sources.size === input.selected.size &&
        [...input.selected.values()].every((ordinal) => ordinal >= 0)
          ? {
              sourceReads: [...input.sources]
                .sort()
                .map((name) => input.selected.get(name))
                .filter((n) => n !== undefined),
            }
          : {}),
        sites: nativeCallSites(),
        hashCalls: [hashDeclarations.get(hash)?.site, ...input.sites].filter(Boolean).join(" | "),
      },
    );
    lastTreeDigest =
      at.treeOperand &&
      input.updates > 1 &&
      input.sources.size > 0 &&
      ordinal !== undefined &&
      typeof value === "string" &&
      encoding === "hex" &&
      /^[0-9a-f]{64}$/u.test(value)
        ? { hex: value, ordinal }
        : undefined;
    streams.delete(hash);
  };
  const provider = (
    kind: "fetch" | "git",
    operation: string,
    material: string,
    result: string,
    at: FirstWorkContext,
  ) => record(kind, operation, identity(material), "", result, [], at);
  return {
    material,
    copyBuffer,
    openArchive,
    listed,
    parser,
    hashCreated,
    hashInput,
    hashCopy,
    digest,
    metadata,
    provider,
    identity,
    markBoundary: () => nextOrdinal++,
    rows: () => [...rows.values()],
  };
};

export const metadataOperations = new Set([
  "access",
  "exists",
  "lstat",
  "stat",
  "readlink",
  "realpath",
]);

/** Primitive result signatures differentiate failed probes, links, bytes changing in place, and directory replacement. */
export const metadataAnswer = (value: unknown, error: unknown): string => {
  if (error !== undefined && error !== null) {
    const code = typeof error === "object" && "code" in error ? error.code : "unknown";
    return JSON.stringify(["failure", code]);
  }
  if (typeof value === "object" && value !== null && "ino" in value) {
    const fields = ["dev", "ino", "mode", "size", "mtimeNs", "ctimeNs", "mtimeMs", "ctimeMs"];
    return JSON.stringify(fields.map((key) => String(Reflect.get(value, key))));
  }
  return JSON.stringify(["success", bytesOf(value)?.toString() ?? value ?? null]);
};

const followsNativeClaim = (before: FirstWorkRow, after: FirstWorkRow): boolean => {
  const selection = before.context;
  const admission = after.context;
  const operation = selection.closure ?? selection.unit;
  return (
    before.kind === "metadata" &&
    after.kind === "metadata" &&
    selection.holder &&
    admission.holder &&
    operation !== undefined &&
    operation === (admission.closure ?? admission.unit) &&
    selection.claimOperation !== undefined &&
    selection.claimOperation === admission.claimOperation &&
    selection.claimStage === "select" &&
    admission.claimStage === "admit" &&
    selection.nativeClaims !== undefined &&
    admission.nativeClaims === selection.nativeClaims + 1
  );
};

const independentlyClaimed = (before: FirstWorkRow, after: FirstWorkRow): boolean => {
  const a = before.context,
    b = after.context;
  return (
    before.kind === "metadata" &&
    after.kind === "metadata" &&
    a.holder &&
    b.holder &&
    a.claimAcquired === true &&
    b.claimAcquired === true &&
    a.claimOperation !== undefined &&
    b.claimOperation !== undefined &&
    a.claimOperation !== b.claimOperation &&
    a.claimSubject !== undefined &&
    b.claimSubject !== undefined &&
    a.claimSubject !== b.claimSubject &&
    a.claimRelation !== undefined &&
    a.claimRelation === b.claimRelation &&
    (a.claimStage === "admit" || a.claimStage === "select") &&
    (b.claimStage === "admit" || b.claimStage === "select")
  );
};

const versionFence = (before: FirstWorkRow, after: FirstWorkRow): boolean =>
  before.kind === "metadata" &&
  ((before.context.contentGuard === "before" &&
    after.context.contentGuard === "after" &&
    before.context.byteReads !== undefined &&
    after.context.byteReads === before.context.byteReads + 1) ||
    ((before.context.contentGuard === "before-list" ||
      before.context.layoutNamespace === "confirmed") &&
      after.context.contentGuard === "after-list" &&
      before.context.directoryReads !== undefined &&
      after.context.directoryReads === before.context.directoryReads + 1)) &&
  before.context.scope === after.context.scope &&
  before.context.holder === after.context.holder &&
  (before.context.closure ?? before.context.unit) ===
    (after.context.closure ?? after.context.unit) &&
  before.context.version === after.context.version;

const primitiveOf = (row: Pick<FirstWorkRow, "operation">) =>
  row.operation.replace(/^promises\./u, "").replace(/Sync$/u, "");
const versionKey = (before: FirstWorkRow, after: FirstWorkRow) => {
  const a = before.context;
  return JSON.stringify([
    before.input,
    a.contentGuard,
    a.byteReads,
    after.context.byteReads,
    a.directoryReads,
    after.context.directoryReads,
    a.scope,
    a.holder,
    a.version,
    a.closure ?? a.unit,
  ]);
};
const confirmedVersionStats = (rows: readonly FirstWorkRow[]) => {
  const keys = new Set<string>();
  const last = new Map<string, FirstWorkRow>();
  const ordered = rows
    .filter((row) => row.kind === "metadata" && primitiveOf(row) === "stat")
    .flatMap((row) => (row.ordinals ?? []).map((order) => ({ row, order })))
    .sort((a, b) => a.order - b.order);
  for (const { row } of ordered) {
    const key = JSON.stringify([row.operation, row.input, row.options, row.result]);
    const prior = last.get(key);
    if (prior && versionFence(prior, row)) keys.add(versionKey(prior, row));
    last.set(key, row);
  }
  return keys;
};

/** A held unit can observe a change after candidate admission. Attribute the first half
 * of its version fence only to a new physical read, followed by that unit's durable write. */
const guardedReadsAfterAdmission = (
  events: readonly { readonly row: FirstWorkRow; readonly ordinal: number }[],
  reads: ReadonlyMap<number, NativePayloadWitness>,
  mutations: readonly MutationWitness[],
  statFences: ReadonlySet<string>,
) => {
  const confirmed = new Set<number>();
  const last = new Map<string, (typeof events)[number]>();
  for (const event of events) {
    const { row } = event;
    if (row.kind !== "metadata" || !["stat", "access"].includes(primitiveOf(row))) continue;
    const key = JSON.stringify([row.operation, row.input, row.options]);
    const prior = last.get(key);
    last.set(key, event);
    if (
      !prior ||
      row.context.contentGuard !== "after" ||
      prior.row.result !== row.result ||
      !versionFence(prior.row, row) ||
      !statFences.has(versionKey(prior.row, row))
    )
      continue;
    const before = prior.row.context;
    const after = row.context;
    // The rollback journal reads on its physical port. Its completed private
    // copy supplies the boundary for this read without a workspace read scope.
    const copiedSource =
      before.scope === undefined &&
      before.port !== undefined &&
      before.port === before.versionSourcePort &&
      before.snapshotStage === "capture" &&
      before.documentUse === "rollback" &&
      before.snapshotClaim !== undefined &&
      before.snapshotClaim === before.documentClaim &&
      before.snapshotClaim === after.snapshotClaim &&
      before.snapshotEntry === row.input &&
      before.savedEntry === row.input &&
      after.savedEntry === row.input &&
      before.savedFileAt !== undefined &&
      before.savedFileAt === after.savedFileAt &&
      event.ordinal < before.savedFileAt;
    if (
      !after.unit ||
      !after.closure ||
      !before.holder ||
      !((before.scope !== undefined && before.boundPort) || copiedSource) ||
      before.port !== after.port ||
      before.versionSourcePort === undefined ||
      before.versionSourcePort !== after.versionSourcePort ||
      before.lastFileRead === undefined ||
      after.lastFileRead === undefined ||
      before.lastFileRead >= after.lastFileRead ||
      before.nativeStatus !== "success" ||
      after.nativeStatus !== "success"
    )
      continue;
    const admission = reads.get(before.lastFileRead);
    const acquired = reads.get(after.lastFileRead);
    if (
      !admission?.admission ||
      !admission.holder ||
      admission.unit ||
      admission.closure ||
      !acquired?.holder ||
      acquired.scope?.id !== after.scope ||
      acquired.unit !== after.unit ||
      acquired.closure !== after.closure ||
      acquired.mutation !== after.version ||
      acquired.sequence === undefined ||
      acquired.sequence !== after.mutationIndex ||
      ![admission, acquired].every(
        (read) =>
          !read.unexplained &&
          read.outcome === "present" &&
          read.target === row.input &&
          /readFile(?:Sync)?$/u.test(read.operation),
      )
    )
      continue;
    const writes = mutations.slice(acquired.sequence);
    if (writes.some((write) => write.unit === acquired.unit && write.closure === acquired.closure))
      confirmed.add(prior.ordinal);
  }
  return confirmed;
};

/** simple-git validates its cwd at construction. Require one real successful process of
 * the matching subcommand and exact cwd after each check, not just two logical Git operations. */
const gitDirectoryChecks = (rows: readonly FirstWorkRow[]) => {
  const pending = new Map<string, FirstWorkRow[]>();
  const checked = new Set<FirstWorkRow>();
  const events = rows
    .filter(
      (row) => row.context.gitDirectory !== undefined && row.context.gitSubcommand !== undefined,
    )
    .flatMap((row) => (row.ordinals ?? []).map((ordinal) => ({ row, ordinal })))
    .sort((a, b) => a.ordinal - b.ordinal);
  for (const { row } of events) {
    const key = JSON.stringify([row.context.gitDirectory, row.context.gitSubcommand]);
    if (row.operation === "statSync" && row.kind === "metadata") {
      const group = pending.get(key) ?? [];
      group.push(row);
      pending.set(key, group);
    } else if (row.kind === "git" && row.operation === row.context.gitSubcommand) {
      const group = pending.get(key);
      if (
        row.result === "0" &&
        group?.length === 1 &&
        group[0] !== undefined &&
        group[0].count === 1
      )
        checked.add(group[0]);
      pending.delete(key);
    }
  }
  return (a: FirstWorkRow, b: FirstWorkRow) =>
    checked.has(a) &&
    checked.has(b) &&
    a.context.gitDirectory === b.context.gitDirectory &&
    a.context.gitSubcommand !== b.context.gitSubcommand;
};

/** Report independently comparable ordinary work. Distinct effect spans do not justify another execution. */
export const assessFirstWork = (rows: readonly FirstWorkRow[]) => {
  const totals = { metadata: 0, parse: 0, hash: 0, fetch: 0, git: 0 };
  const comparable = new Map<
    string,
    { row: FirstWorkRow; count: number; owners: Set<string>; receipts: FirstWorkRow[] }
  >();
  for (const row of rows) {
    totals[row.kind] += row.count;
    const at = row.context;
    if (!at.active || at.scope === undefined) continue;
    if (row.kind === "metadata" && !at.observations) continue;
    if (row.kind === "fetch" && !["GET", "HEAD"].includes(row.operation)) continue;
    const key = JSON.stringify([
      row.kind,
      row.operation,
      row.input,
      row.options,
      row.result,
      at.scope,
      at.version,
      at.holder,
      at.closure ?? at.unit,
    ]);
    const candidate = comparable.get(key);
    if (candidate) {
      candidate.count += row.count;
      candidate.receipts.push(row);
      if (at.owner !== undefined) candidate.owners.add(at.owner);
    } else {
      comparable.set(key, {
        row,
        count: row.count,
        owners: new Set(at.owner ? [at.owner] : []),
        receipts: [row],
      });
    }
  }
  const statFences = confirmedVersionStats(rows);
  const guarded = (receipts: readonly FirstWorkRow[]) => {
    if (receipts.length !== 2) return false;
    const [before, after] = receipts;
    return (
      before !== undefined &&
      after !== undefined &&
      before.count === 1 &&
      after.count === 1 &&
      versionFence(before, after) &&
      (primitiveOf(before) === "stat" ||
        (primitiveOf(before) === "access" && statFences.has(versionKey(before, after))))
    );
  };
  const gitGuards = gitDirectoryChecks(rows);
  const groups = [...comparable.values()].filter((entry) => entry.count > 1);
  const fileVersionFences = groups.filter((entry) => guarded(entry.receipts)).length;
  const claimed = (entry: (typeof groups)[number]) => {
    const [before, after] = entry.receipts;
    return (
      entry.count === 2 &&
      before !== undefined &&
      after !== undefined &&
      before.count === 1 &&
      after.count === 1 &&
      followsNativeClaim(before, after)
    );
  };
  const nativeClaimFences = groups.filter(claimed).length;
  const distinctTrees = (entry: (typeof groups)[number]) =>
    entry.row.kind === "hash" &&
    entry.receipts.every((row) => row.count === 1 && Boolean(row.context.treeAuthority)) &&
    new Set(entry.receipts.map((row) => row.context.treeAuthority)).size === entry.count;
  const distinctTreeHashes = groups.filter(distinctTrees).length;
  const separateGitProcesses = (entry: (typeof groups)[number]) => {
    const [a, b] = entry.receipts;
    return entry.count === 2 && a !== undefined && b !== undefined && gitGuards(a, b);
  };
  const repeats = groups
    .filter(
      (entry) =>
        !guarded(entry.receipts) &&
        !claimed(entry) &&
        !distinctTrees(entry) &&
        !separateGitProcesses(entry),
    )
    .map(({ row, count, owners }) => ({
      kind: row.kind,
      operation: row.operation,
      input: row.input,
      sources: row.sources,
      result: row.result,
      scope: row.context.scope,
      boundary: row.context.boundary,
      count,
      owners: [...owners],
    }));
  return { totals, fileVersionFences, nativeClaimFences, distinctTreeHashes, repeats };
};

interface MutationWitness {
  readonly createdExclusiveFile?: true | undefined;
  readonly symlinkSource?: string | undefined;
  readonly fileWriteLock?: string | undefined;
  readonly retirement?: string | undefined;
  readonly skillPlacement?: { readonly invocation: string; readonly source: string } | undefined;
  readonly directoryCreation?: string | undefined;
  readonly releasedLockDirectory?: string | undefined;
  readonly lockTransition?: string | undefined;
  readonly transaction?: number | undefined;
  readonly changedDirectories?: readonly string[] | undefined;
  readonly operation: string;
  readonly targets: readonly string[];
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
}

/** Every first-consumer result participates. Ordered native events and completed writes
 * distinguish a real changed input/admission from a different name on a span. */
export const reconcileFirstWork = (
  rows: readonly FirstWorkRow[],
  mutations: readonly MutationWitness[],
  payloads: readonly NativePayloadWitness[] = [],
  challengedRetirements: ReadonlySet<string> = new Set(),
) => {
  const confirmedInsertion = confirmedInsertionWrites(payloads, mutations);
  const payloadByOrdinal = new Map(
    payloads.flatMap((row) => (row.ordinal === undefined ? [] : [[row.ordinal, row] as const])),
  );
  const events = rows
    .flatMap((row) => (row.ordinals ?? []).map((ordinal) => ({ ordinal, row })))
    .sort((a, b) => a.ordinal - b.ordinal);
  const temporaryLinks = confirmedTemporaryLinkChecks(events, mutations, payloads);
  const checkedPublishedDocument = documentPublicationReadbacks(events, payloads, mutations);
  const checkedDocumentReceipt = documentReceiptSelections(events, payloadByOrdinal, mutations);
  const lockedReceipts = lockedReceiptLookups(events);
  const publicationRoute = journaledPublicationRoutes(events, mutations, lockedReceipts, payloads);
  const checkedReceiptStore = receiptVersionsAcrossDocumentPublication(
    events,
    mutations,
    lockedReceipts,
  );
  const fileLockRoutes = fileLockRouteChecks(events, lockedReceipts, payloads, mutations);
  const capturedDocuments = claimedDocumentCopies(rows);
  const documentChecks = materializationDocumentChecks(rows, mutations, payloadByOrdinal);
  const writeNominations = nominatedMutationRoutes(events, mutations);
  const fileRechecks = journaledFileRechecks(events, mutations);
  const heldPreimage = heldClaimPreimageChecks(rows, fileRechecks);
  const confirmedParents = confirmedCreationParents(events, mutations);
  const publishedParent = publishedParentAdmissions(events, mutations);
  const journaledDirectories = confirmedDirectoryListings(rows, mutations);
  const grantedChild = grantedChildSelections(rows, journaledDirectories);
  const checkedAfterJournal = new Set<string>();
  const markerChecks = markerVersionFences(rows);
  const retirementCheck = retirementRouteChecks(rows, mutations, challengedRetirements);
  const skillWork = nativeSkillWorkEvidence(events, mutations);
  const copiedSource = acquiredCopySelections(payloads, mutations);
  const copyRoots = confirmedCopyRoots(events, mutations);
  const linkAdmission = publishedLinkAdmissions(events, mutations);
  const groupedPlacement = groupedSkillPlacements(events, mutations);
  const reviewedFile = reviewedFileSelections(payloads);
  const acquiredCandidate = confirmedCandidateAdmissions(events, payloadByOrdinal);
  const confirmedRoot = confirmedAuthoredRootNamespace(rows);
  const requiredLayoutEntries = changedRootEntryChecks(rows);
  const statFences = confirmedVersionStats(rows);
  const gitGuards = gitDirectoryChecks(rows);
  const admittedReadGuards = guardedReadsAfterAdmission(
    events,
    payloadByOrdinal,
    mutations,
    statFences,
  );
  const verifiesPublishedPackage = publishedPackageVerification(mutations, rows, payloadByOrdinal);
  const byInput = new Map<string, FirstWorkRow>();
  const hashesByPhysicalTree = new Map<string, FirstWorkRow>();
  const framedHashes = new Map<number, FirstWorkRow>();
  const selectedTree = (row: FirstWorkRow) => {
    const input = row.context.framedDigest;
    if (input === undefined) return readPhysicalTree(row, payloadByOrdinal);
    const inner = framedHashes.get(input);
    const outer = row.context;
    if (
      !inner ||
      inner.context.treeOperand !== outer.treeOperand ||
      inner.context.holder !== outer.holder ||
      inner.context.scope !== outer.scope ||
      inner.context.unit !== outer.unit ||
      inner.context.closure !== outer.closure ||
      inner.context.port !== outer.port ||
      inner.context.mutationIndex !== outer.mutationIndex
    )
      return undefined;
    return readPhysicalTree(inner, payloadByOrdinal);
  };
  const initialVersions = new Map<string, FirstWorkRow>();
  const initialConfirmations = new Set<string>();
  const witnessedStages = new Set<string>();
  const publicationClaims = new Set<string>();
  const journalSubjects = new Set<string>();
  const mutationKey = (target: string, unit: string | undefined, closure: string | undefined) =>
    JSON.stringify([target, unit, closure]);
  const lastWrite = new Map<string, number>();
  for (const [index, mutation] of mutations.entries())
    for (const target of mutation.targets)
      lastWrite.set(mutationKey(target, mutation.unit, mutation.closure), index);
  const snapshotStages = new Set<string>();
  const completedCopyGuards = new Set<string>();
  const directoryChecks = new Set<string>();
  const directoryProposals = new Map<string, FirstWorkRow>();
  const acquiredDirectories = new Map<string, FirstWorkContext>();
  const selectedSkillChecks = new Set<string>();
  const placedSkills = new Map(
    mutations.flatMap((write, index) =>
      write.operation === "symlink" && write.skillPlacement && write.targets.length === 1
        ? [
            [
              JSON.stringify([
                write.unit,
                write.closure,
                write.skillPlacement.invocation,
                write.targets[0],
                write.skillPlacement.source,
              ]),
              index,
            ] as const,
          ]
        : [],
    ),
  );
  const created = new Map(
    mutations.flatMap((m, index) =>
      m.operation === "mkdir" && m.directoryCreation
        ? [[m.directoryCreation, { write: m, index }] as const]
        : [],
    ),
  );
  const placedSkill = (row: FirstWorkRow) => {
    const c = row.context;
    const check = c.skillSourceCheck;
    return check && row.sources.length === 1
      ? placedSkills.get(
          JSON.stringify([c.unit, c.closure, check.invocation, check.destination, row.sources[0]]),
        )
      : undefined;
  };
  const releasedBy = (index: number, target: string, transition: string) => {
    const removal = mutations[index];
    if (
      removal?.operation !== "rmdir" ||
      removal.targets.length !== 1 ||
      removal.targets[0] !== target ||
      !removal.releasedLockDirectory
    )
      return false;
    const mkdir = created.get(removal.releasedLockDirectory);
    return (
      mkdir !== undefined &&
      mkdir.index < index &&
      mkdir.write.targets.length === 1 &&
      mkdir.write.targets[0] === target &&
      mkdir.write.lockTransition === transition
    );
  };
  const creationWitness = (row: FirstWorkRow) => {
    const c = row.context,
      entry = c.directoryEntry,
      stage = c.directoryStage;
    if (
      row.kind !== "metadata" ||
      !entry ||
      !stage ||
      !c.directoryCreation ||
      row.sources.length !== 1 ||
      c.mutationIndex === undefined
    )
      return undefined;
    const src = row.sources[0];
    if (!src || !["stat", "lstat", "access", "realpath", "readlink"].includes(primitiveOf(row)))
      return undefined;
    const subject = /\/(?:axm\.json|\.axm)$/u.test(src) ? src.slice(0, src.lastIndexOf("/")) : src;
    if (entry !== subject && !entry.startsWith(subject.endsWith("/") ? subject : subject + "/"))
      return undefined;
    const event = created.get(c.directoryCreation);
    if (
      !event ||
      !event.write.targets.includes(entry) ||
      event.write.unit !== c.unit ||
      event.write.closure !== c.closure ||
      event.write.transaction !== c.transaction ||
      (stage === "admit" ? c.mutationIndex > event.index : c.mutationIndex <= event.index)
    )
      return undefined;
    if (c.holder && (c.unit || c.closure || c.transaction))
      return { entry, stage, index: event.index };
    if (
      !c.holder &&
      c.lockTransition &&
      c.lockTransition === event.write.lockTransition &&
      event.write.targets.length === 1 &&
      (entry === "<workspace>/.axm" || entry === "<workspace>/.axm/tmp")
    )
      return { entry, stage, index: event.index, lock: c.lockTransition };
    return undefined;
  };
  const journalSubject = (row: FirstWorkRow) => {
    const context = row.context,
      entry = context.journalEntry;
    if (
      row.kind !== "metadata" ||
      !["stat", "lstat", "realpath"].includes(primitiveOf(row)) ||
      !context.holder ||
      !context.journalClaim ||
      !entry ||
      !(context.unit || context.closure) ||
      context.mutationIndex === undefined ||
      row.sources.length !== 1
    )
      return undefined;
    const ancestor = row.sources[0];
    if (
      !ancestor ||
      entry === ancestor ||
      !entry.startsWith(ancestor.endsWith("/") ? ancestor : ancestor + "/")
    )
      return undefined;
    if (
      context.snapshotEntry === entry &&
      context.savedEntry === entry &&
      context.snapshot &&
      context.snapshotClaim === context.journalClaim &&
      context.snapshotStage === "ancestors"
    )
      return entry;
    const committed = lastWrite.get(mutationKey(entry, context.unit, context.closure));
    return committed !== undefined && committed >= context.mutationIndex ? entry : undefined;
  };
  const causes: Record<string, number> = {};
  const unresolved = new Map<
    string,
    {
      kind: FirstWorkRow["kind"];
      operation: string;
      source: string | undefined;
      from: string | undefined;
      to: string | undefined;
      count: number;
      example: { readonly previous: number | undefined; readonly current: number };
    }
  >();
  const accountable = (cause: string) => {
    causes[cause] = (causes[cause] ?? 0) + 1;
  };
  const parentOf = (parent: string, child: string) =>
    parent === child || child.startsWith(parent.endsWith("/") ? parent : parent + "/");
  for (const { row, ordinal } of events) {
    const key = JSON.stringify([row.kind, row.operation, row.input, row.options]);
    const receipt = row.context;
    const isSnapshotEntry =
      row.kind === "metadata" &&
      primitiveOf(row) === "lstat" &&
      receipt.snapshot &&
      receipt.snapshotClaim &&
      receipt.holder &&
      (receipt.unit || receipt.closure) &&
      receipt.snapshotEntry &&
      row.sources.length === 1 &&
      row.sources[0] === receipt.snapshotEntry &&
      receipt.snapshotStage &&
      receipt.entryKind &&
      (receipt.entryKind === receipt.capturedKind ||
        fileRechecks.get(receipt.snapshotClaim) === row);
    const snapshotKey = JSON.stringify([receipt.snapshot, receipt.snapshotStage, key]);
    const firstAtSnapshot = isSnapshotEntry && !snapshotStages.has(snapshotKey);
    if (isSnapshotEntry) snapshotStages.add(snapshotKey);
    if (
      receipt.directoryCreation &&
      receipt.directoryClaimTarget &&
      receipt.claimAcquired &&
      receipt.claimOperation &&
      receipt.claimStage === "admit" &&
      receipt.claimRelation === "entry"
    )
      acquiredDirectories.set(receipt.directoryCreation, receipt);
    const creation = creationWitness(row);
    if (creation?.stage === "admit")
      directoryProposals.set(JSON.stringify([receipt.directoryCreation, key]), row);
    const directoryKey = JSON.stringify([key, creation?.index, creation?.stage]);
    const firstForDirectory = creation !== undefined && !directoryChecks.has(directoryKey);
    if (creation) directoryChecks.add(directoryKey);
    const placement = placedSkill(row);
    const skillKey = JSON.stringify([placement, key]);
    const firstBeforePlacement =
      placement !== undefined &&
      receipt.skillSourceCheck?.stage === "publish" &&
      !selectedSkillChecks.has(skillKey);
    if (firstBeforePlacement) selectedSkillChecks.add(skillKey);
    const journal = journalSubject(row);
    const journalKey = JSON.stringify([row.context.unit, row.context.closure, journal, key]);
    const firstForJournal = journal && !journalSubjects.has(journalKey);
    if (journal) journalSubjects.add(journalKey);
    const claimKey = JSON.stringify([row.context.claimOperation, row.context.claimStage, key]);
    const firstAtStage = !witnessedStages.has(claimKey);
    if (row.context.claimAcquired === true) witnessedStages.add(claimKey);
    let prior = byInput.get(key);
    byInput.set(key, row);
    if (
      row.context.initializedDocument === "before" &&
      row.context.nativeStatus === "ENOENT" &&
      primitiveOf(row) === "stat"
    )
      initialVersions.set(key, row);
    if (row.kind === "hash" && row.context.sourceReads?.length) framedHashes.set(ordinal, row);
    const streamed = selectedTree(row);
    const tree = row.kind === "hash" && (row.context.treeAuthority ?? streamed);
    if (tree) {
      const treeKey = JSON.stringify([key, tree]);
      const earlier = hashesByPhysicalTree.get(treeKey);
      hashesByPhysicalTree.set(treeKey, row);
      if (!earlier && prior?.context.treeAuthority && prior.context.treeAuthority !== tree) {
        accountable("independent-physical-tree");
        continue;
      }
      if (!earlier && prior && streamed) {
        const previous = selectedTree(prior);
        if (previous && previous !== streamed) {
          accountable("framed-independent-selected-physical-trees");
          continue;
        }
      }
      prior = earlier ?? prior;
    }
    if (!prior) {
      accountable("first-native-input");
      continue;
    }
    const a = prior.context,
      b = row.context;
    if (
      row.kind === "metadata" &&
      primitiveOf(row) === "stat" &&
      row.sources.length === 1 &&
      row.sources[0] === "<workspace>/" &&
      a.nativeStatus === "success" &&
      b.nativeStatus === "success" &&
      !a.holder &&
      !b.holder &&
      a.port !== undefined &&
      a.port === b.port &&
      a.lockTransition &&
      a.lockTransition === b.lockTransition &&
      a.mutationIndex !== undefined &&
      b.mutationIndex === a.mutationIndex + 1 &&
      releasedBy(a.mutationIndex, "<workspace>/.axm/tmp", a.lockTransition) &&
      releasedBy(b.mutationIndex, "<workspace>/.axm", a.lockTransition)
    ) {
      accountable("rechecked-the-workspace-root-between-removing-its-two-proven-lock-directories");
      continue;
    }
    const temporaryLink = temporaryLinks.get(ordinal);
    if (temporaryLink) {
      accountable(temporaryLink);
      continue;
    }
    if (writeNominations.has(ordinal)) {
      accountable("nominated-the-verified-native-lease-for-a-committed-directory-entry-mutation");
      continue;
    }
    if (confirmedParents.get(ordinal) === prior) {
      accountable("confirmed-the-physical-parent-after-its-live-identity-before-exclusive-mkdir");
      continue;
    }
    const receiptLookup =
      lockedReceipts.get(ordinal) ??
      fileLockRoutes.get(ordinal) ??
      publicationRoute(prior, row, ordinal);
    if (receiptLookup) {
      accountable(receiptLookup);
      continue;
    }
    if (checkedReceiptStore(prior, ordinal)) {
      accountable("confirmed-the-receipt-store-under-its-own-grant-after-the-document-rename");
      continue;
    }
    if (checkedPublishedDocument(prior, ordinal)) {
      accountable(
        "selected-the-native-file-for-its-structural-inverse-after-journal-publication-readback",
      );
      continue;
    }
    if (checkedDocumentReceipt(prior, ordinal)) {
      accountable(
        "confirmed-the-document-after-receipt-selection-before-publishing-its-staged-replacement",
      );
      continue;
    }
    const insertionBoundary = confirmedInsertion(prior, row);
    if (insertionBoundary) {
      accountable(insertionBoundary);
      continue;
    }
    const inputCondition = a.publicationCondition;
    const currentCondition = b.publicationCondition;
    if (
      row.kind === "hash" &&
      row.options === "sha256" &&
      inputCondition?.gate === "preview" &&
      currentCondition?.gate === "upload" &&
      inputCondition.entry === currentCondition.entry &&
      currentCondition.claim !== undefined
    ) {
      const right = JSON.stringify([currentCondition.entry, currentCondition.claim]);
      if (!publicationClaims.has(right)) {
        publicationClaims.add(right);
        accountable("fresh-file-Registry-publication-condition");
        continue;
      }
    }
    const previousArchive = a.archiveRead,
      archive = b.archiveRead;
    if (
      row.kind === "hash" &&
      row.options === "sha512" &&
      previousArchive &&
      archive &&
      previousArchive.read !== archive.read &&
      previousArchive.source === archive.source &&
      previousArchive.stage === (a.registryStage ?? a.archiveDecision) &&
      archive.stage === (b.registryStage ?? b.archiveDecision)
    ) {
      if (
        a.archiveDecision === "admit" &&
        b.archiveDecision === "admit" &&
        previousArchive.stage === "planning-acquisition" &&
        archive.stage === "planning-review" &&
        a.scope !== undefined &&
        b.scope !== undefined &&
        a.scope !== b.scope &&
        b.freshBoundary === "live-source"
      ) {
        accountable("fresh-Registry-planning-exposure");
        continue;
      }
      if (
        a.archiveDecision === "admit" &&
        b.archiveDecision === "admit" &&
        b.archiveCallback &&
        (previousArchive.stage === "planning-acquisition" ||
          previousArchive.stage === "planning-review") &&
        archive.stage === "before-acquisition"
      ) {
        accountable("fresh-Registry-acquisition-after-planning");
        continue;
      }
      if (
        previousArchive.stage === "before-acquisition" &&
        archive.stage === "after-confirmation"
      ) {
        accountable("fresh-Registry-archive-after-confirmation");
        continue;
      }
      if (
        a.archiveCallback &&
        a.archiveCallback === b.archiveCallback &&
        a.archiveDecision === "admit" &&
        b.archiveDecision === "consume"
      ) {
        accountable("fresh-Registry-archive-in-admitted-callback");
        continue;
      }
    }
    const retirementCause = retirementCheck(prior, row, ordinal);
    if (retirementCause !== undefined) {
      accountable(retirementCause);
      continue;
    }
    const finalDirectory = b.directoryVerification;
    if (
      finalDirectory &&
      a.directoryCreation &&
      a.directoryCreation === b.verifiedDirectoryCreation &&
      a.directoryEntry === finalDirectory.entry &&
      (a.directoryStage === "created" || a.directoryStage === "recorded") &&
      a.holder &&
      b.holder &&
      a.port !== undefined &&
      a.port === b.port &&
      a.transaction !== undefined &&
      a.transaction === b.transaction &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      a.mutationIndex === b.mutationIndex &&
      b.mutationIndex !== undefined &&
      row.kind === "metadata" &&
      row.sources.length === 1 &&
      a.nativeStatus === b.nativeStatus &&
      (b.nativeStatus === "success" || b.nativeStatus === "ENOENT") &&
      prior.result === row.result &&
      ["realpath", "lstat", "access", "stat", "readlink"].includes(primitiveOf(row))
    ) {
      const source = row.sources[0];
      const once = JSON.stringify([key, finalDirectory.id]);
      if (
        source &&
        parentOf(source.replace(/\/(?:axm\.json|\.axm)$/u, ""), finalDirectory.entry) &&
        !checkedAfterJournal.has(once) &&
        journaledDirectories(
          a.directoryCreation,
          finalDirectory.entry,
          b.mutationIndex,
          b.unit,
          b.closure,
        )
      ) {
        checkedAfterJournal.add(once);
        accountable(
          "revalidated-the-complete-created-route-after-its-empty-directory-entered-the-journal",
        );
        continue;
      }
    }
    if (admittedReadGuards.has(ordinal) && (a.scope !== b.scope || a.closure !== b.closure)) {
      accountable("selected-file-version-before-a-settling-unit-read-its-own-current-bytes");
      continue;
    }
    if (grantedChild(prior, row, ordinal)) {
      accountable("selected-the-separately-granted-child-after-verifying-its-created-parent");
      continue;
    }
    if (markerChecks.has(ordinal)) {
      accountable("confirmed-the-directory-version-after-both-workspace-markers-were-absent");
      continue;
    }
    if (verifiesPublishedPackage(prior, row, ordinal)) {
      accountable("verified-the-subject-package-after-its-durable-configured-row-publication");
      continue;
    }
    if (treeFollowingProjection(prior, row, payloadByOrdinal, mutations, rows, ordinal)) {
      accountable("verified-the-current-package-and-the-native-output-published-by-its-unit");
      continue;
    }
    const inputCause = matchedDerivedInput(prior, row, payloadByOrdinal, { native: rows, ordinal });
    if (inputCause) {
      accountable(inputCause);
      continue;
    }
    if (prior.result !== row.result) {
      accountable("changed-native-result");
      continue;
    }
    if (
      versionFence(prior, row) &&
      (primitiveOf(row) === "stat" ||
        (primitiveOf(row) === "access" && statFences.has(versionKey(prior, row))))
    ) {
      if (
        a.initializedDocument === "before" &&
        b.initializedDocument === "after" &&
        b.nativeStatus === "success"
      )
        initialVersions.set(key, row);
      accountable(
        b.contentGuard === "after-list"
          ? "native-directory-version-surrounds-returned-members"
          : "native-file-version-surrounds-returned-bytes",
      );
      continue;
    }
    if (b.initializedDocument === "confirm") {
      const original = initialVersions.get(key);
      const selected = JSON.stringify([key, b.scope, b.holder, b.closure ?? b.unit]);
      if (
        original?.result === row.result &&
        original.context.nativeStatus === b.nativeStatus &&
        original.context.version === b.version &&
        original.context.byteReads === b.byteReads &&
        !initialConfirmations.has(selected)
      ) {
        initialConfirmations.add(selected);
        accountable("selected-document-version-confirmed-at-first-demand");
        continue;
      }
    }
    if (requiredLayoutEntries(prior, row, ordinal)) {
      accountable(
        "checked-the-previously-absent-authored-entry-after-its-parent-namespace-changed",
      );
      continue;
    }
    if (confirmedRoot(row, ordinal)) {
      accountable("selected-authored-entries-confirmed-by-the-current-root-namespace");
      continue;
    }
    if (reviewedFile(prior, row)) {
      accountable("rechecked-the-selected-file-for-the-bracketed-execution-review");
      continue;
    }
    const parent = publishedParent(prior, row, ordinal);
    if (parent) {
      accountable(parent);
      continue;
    }
    const selectedSkill = skillWork.selection(prior, row, ordinal);
    if (selectedSkill) {
      accountable(selectedSkill);
      continue;
    }
    if (skillWork.firstCensus(prior, row, ordinal)) {
      accountable("enumerated-native-links-after-publishing-the-selected-package");
      continue;
    }
    if (skillWork.census(prior, row, ordinal)) {
      accountable("confirmed-the-first-versioned-directory-census-after-a-live-link-lookup");
      continue;
    }
    if (copyRoots.has(ordinal)) {
      accountable("confirmed-the-staging-directory-after-selecting-its-absent-output-members");
      continue;
    }
    if (copiedSource(prior, row)) {
      accountable("selected-the-current-measured-scratch-member-for-its-locked-copy");
      continue;
    }
    if (groupedPlacement(prior, row, ordinal)) {
      accountable("admitted-the-actual-child-of-a-physically-grouped-skill-destination");
      continue;
    }
    if (linkAdmission(prior, row, ordinal)) {
      accountable("authorized-the-native-link-to-its-newly-published-package");
      continue;
    }
    if (skillWork.closure(prior, row, ordinal)) {
      accountable(
        b.scope !== undefined
          ? "verified-current-selected-native-skill-after-the-accepted-row-comparison"
          : b.contentGuard === "before-list" && row.input !== "<workspace>/"
            ? "confirmed-the-readable-directory-census-for-the-next-restored-native-link"
            : "confirmed-the-native-namespace-for-the-next-physically-published-skill",
      );
      continue;
    }
    if (capturedDocuments(prior, row, ordinal)) {
      accountable("confirmed-the-selected-document-under-its-new-rollback-claim-before-copy");
      continue;
    }
    const materializedDocument = documentChecks(prior, row);
    if (materializedDocument) {
      accountable(materializedDocument);
      continue;
    }
    if (
      row.kind === "metadata" &&
      ["stat", "access"].includes(primitiveOf(row)) &&
      row.sources.length === 1 &&
      row.sources[0] === b.copiedEntry &&
      b.copiedEntry !== undefined &&
      b.copiedEntry === b.snapshotEntry &&
      a.snapshotStage === "capture" &&
      (a.contentGuard === "before" || a.contentGuard === "after") &&
      b.snapshotStage === "copied" &&
      b.snapshot &&
      b.snapshot === a.snapshot &&
      a.snapshotEntry === b.snapshotEntry &&
      b.snapshotClaim &&
      a.snapshotClaim === b.snapshotClaim &&
      a.holder &&
      b.holder &&
      (b.unit || b.closure) &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      a.port !== undefined &&
      a.port === b.port &&
      a.nativeStatus === "success" &&
      b.nativeStatus === "success" &&
      a.version !== undefined &&
      a.version === b.version &&
      prior.result === row.result &&
      !completedCopyGuards.has(snapshotKey)
    ) {
      completedCopyGuards.add(snapshotKey);
      accountable("confirmed-the-native-file-version-after-its-exact-closure-backup-completed");
      continue;
    }
    if (
      firstAtSnapshot &&
      a.holder &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      a.snapshot === b.snapshot &&
      a.snapshotEntry === b.snapshotEntry &&
      a.entryKind === b.entryKind &&
      a.nativeStatus === b.nativeStatus
    ) {
      if (
        (b.snapshotStage === "capture" || b.snapshotStage === "recheck") &&
        a.claimOperation === b.snapshotClaim &&
        a.claimStage === "admit" &&
        a.claimRelation === "entry" &&
        a.claimAcquired
      ) {
        accountable("selected-the-rollback-preimage-after-native-entry-admission");
        continue;
      }
      if (
        a.snapshotStage === "capture" &&
        b.snapshotStage === "verify" &&
        b.observedAncestor &&
        a.capturedKind === b.capturedKind &&
        a.snapshotClaim === b.snapshotClaim
      ) {
        accountable("confirmed-the-rollback-entry-after-reading-its-preimage-and-ancestors");
        continue;
      }
    }
    if (
      firstAtStage &&
      row.kind === "metadata" &&
      a.holder &&
      b.holder &&
      (a.unit || a.closure) &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      a.fileLock &&
      a.fileLock === b.fileLock &&
      a.selectedFile &&
      a.selectedFile === b.fileClaimTarget &&
      b.claimStage === "admit" &&
      b.claimRelation &&
      b.claimAcquired &&
      b.claimOperation
    ) {
      accountable("revalidated-the-nominated-file-after-acquiring-its-exact-native-claim");
      continue;
    }
    if (
      firstAtStage &&
      newClaimRequiredLookup(
        prior.ordinals?.filter((order) => order < ordinal).at(-1),
        row,
        ordinal,
      )
    ) {
      accountable("checked-the-current-route-after-its-physical-lease-gained-this-target");
      continue;
    }
    if (
      firstAtStage &&
      heldPreimage(prior.ordinals?.filter((order) => order < ordinal).at(-1), row, ordinal)
    ) {
      accountable(
        b.claimOperation && fileRechecks.has(b.claimOperation)
          ? "readmitted-the-held-journaled-file-before-its-next-native-publication"
          : "readmitted-the-held-entry-before-capturing-its-own-closure-preimage",
      );
      continue;
    }
    if (followsNativeClaim(prior, row)) {
      accountable("native-claim-table-read-before-live-readmission");
      continue;
    }
    if (gitGuards(prior, row)) {
      accountable("independent-git-processes-checked-their-working-directory");
      continue;
    }
    const earlierSkill = a.skillSourceCheck;
    const skill = b.skillSourceCheck;
    if (
      row.kind === "metadata" &&
      ["lstat", "realpath", "stat"].includes(primitiveOf(row)) &&
      row.sources.length === 1 &&
      skill?.stage === "publish" &&
      earlierSkill &&
      skill.invocation === earlierSkill.invocation &&
      a.holder &&
      b.holder &&
      (b.unit || b.closure) &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      a.port !== undefined &&
      a.port === b.port &&
      b.mutationIndex !== undefined
    ) {
      const priorPlacement = placedSkill(prior);
      if (
        firstBeforePlacement &&
        placement !== undefined &&
        priorPlacement !== undefined &&
        b.mutationIndex <= placement &&
        (earlierSkill.stage === "inspect" || priorPlacement !== placement)
      ) {
        accountable("confirmed-the-selected-skill-source-before-its-own-native-link-publication");
        continue;
      }
    }
    if (
      firstAtStage &&
      b.claimStage === "admit" &&
      b.claimAcquired &&
      b.claimRelation &&
      b.claimOperation &&
      b.holder &&
      b.port !== undefined &&
      b.directoryCreation &&
      b.mutationIndex !== undefined &&
      creationWitness(prior)?.stage === "admit"
    ) {
      // Sibling mkdirs can interleave their reads of a common ancestor. The
      // acquiring writer must match its own prior proposal, even in that case.
      const earlier = directoryProposals.get(JSON.stringify([b.directoryCreation, key]));
      const proposal = earlier && creationWitness(earlier);
      if (
        earlier &&
        proposal &&
        earlier.context.unit === b.unit &&
        earlier.context.closure === b.closure &&
        earlier.context.port === b.port &&
        earlier.context.transaction === b.transaction &&
        earlier.context.version === b.version &&
        earlier.result === row.result &&
        b.directoryClaimTarget === proposal.entry &&
        earlier.context.mutationIndex !== undefined &&
        earlier.context.mutationIndex <= b.mutationIndex &&
        b.mutationIndex <= proposal.index
      ) {
        accountable("revalidated-the-proposed-directory-after-acquiring-its-native-claim");
        continue;
      }
    }
    if (
      creation &&
      firstForDirectory &&
      a.unit === b.unit &&
      a.closure === b.closure &&
      a.transaction === b.transaction
    ) {
      if (
        creation.stage === "created" &&
        a.holder &&
        b.holder &&
        (b.unit || b.closure || b.transaction) &&
        a.directoryCreation === b.directoryCreation &&
        a.claimAcquired &&
        a.claimOperation &&
        a.claimStage === "admit" &&
        a.claimRelation &&
        a.directoryClaimTarget === creation.entry &&
        a.mutationIndex !== undefined &&
        a.mutationIndex <= creation.index &&
        b.mutationIndex === creation.index + 1
      ) {
        accountable("identified-created-directory-after-exclusive-mkdir-on-the-admitted-entry");
        continue;
      }
      if (
        creation.stage === "recorded" &&
        b.emptyDirectoryPublication &&
        b.directoryCreation &&
        a.directoryCreation === b.directoryCreation &&
        a.directoryStage === "created" &&
        b.port !== undefined &&
        a.port === b.port &&
        a.mutationIndex === b.mutationIndex &&
        b.mutationIndex === creation.index + 1 &&
        row.sources[0] === creation.entry &&
        a.nativeStatus === "success" &&
        b.nativeStatus === "success" &&
        prior.result === row.result &&
        ["realpath", "lstat"].includes(primitiveOf(row))
      ) {
        const claim = acquiredDirectories.get(b.directoryCreation);
        if (
          claim &&
          claim.directoryClaimTarget === creation.entry &&
          claim.transaction === b.transaction &&
          claim.unit === b.unit &&
          claim.closure === b.closure &&
          claim.port === b.port &&
          claim.holder &&
          claim.mutationIndex !== undefined &&
          claim.mutationIndex <= creation.index
        ) {
          accountable("confirmed-the-exclusively-created-empty-directory-before-journaling-it");
          continue;
        }
      }
      // A native grant observed the absent child. The successful exclusive mkdir and its
      // independently journaled, empty inode bound both sides of the write. This remains
      // true when the preceding observation of an ancestor came from a different reader.
      const journal =
        b.directoryCreation &&
        journaledDirectories(
          b.directoryCreation,
          creation.entry,
          creation.index + 1,
          b.unit,
          b.closure,
        );
      if (
        journal &&
        journal.absentAt !== undefined &&
        journal.absentAt < ordinal &&
        b.holder &&
        b.port !== undefined &&
        a.port === b.port &&
        journal.claim.port === b.port &&
        journal.claim.transaction === b.transaction &&
        journal.claim.mutationIndex === creation.index &&
        (b.nativeStatus === "success" || b.nativeStatus === "ENOENT")
      ) {
        if (creation.stage === "admit" && b.mutationIndex === creation.index) {
          accountable(
            "authorized-the-child-route-after-its-native-grant-observed-the-absent-entry",
          );
          continue;
        }
        if (creation.stage === "created" && b.mutationIndex === creation.index + 1) {
          accountable("captured-the-new-directory-route-for-its-confirmed-empty-rollback-receipt");
          continue;
        }
      }
      const previous = creationWitness(prior);
      const sameCreation =
        previous &&
        creation.index === previous.index &&
        previous.stage === "admit" &&
        creation.stage === "created";
      const nextComponent =
        previous &&
        previous.stage !== "recorded" &&
        creation.stage !== "recorded" &&
        creation.index > previous.index &&
        creation.entry.startsWith(previous.entry + "/") &&
        b.mutationIndex !== undefined &&
        previous.index < b.mutationIndex;
      if (sameCreation || nextComponent) {
        if (!creation.lock && !previous.lock) {
          accountable("checked-the-native-route-for-a-confirmed-directory-creation");
          continue;
        }
        if (
          creation.lock &&
          previous.lock === creation.lock &&
          a.port !== undefined &&
          a.port === b.port &&
          a.nativeStatus === b.nativeStatus &&
          (b.nativeStatus === "success" || b.nativeStatus === "ENOENT") &&
          prior.result === row.result &&
          (sameCreation
            ? a.mutationIndex === creation.index && b.mutationIndex === creation.index + 1
            : previous.stage === "created" &&
              creation.stage === "admit" &&
              previous.index + 1 === creation.index &&
              a.mutationIndex === creation.index &&
              b.mutationIndex === creation.index)
        ) {
          accountable("checked-the-created-lock-directory-used-by-the-same-native-holder");
          continue;
        }
      }
    }
    if (
      firstForJournal &&
      a.claimAcquired &&
      a.claimRelation === "ancestor" &&
      a.claimStage === "admit" &&
      a.claimOperation === b.journalClaim &&
      a.holder &&
      a.unit === b.unit &&
      a.closure === b.closure
    ) {
      accountable("saved-live-ancestor-for-rollback-after-acquiring-its-exact-target");
      continue;
    }
    if (
      firstForJournal &&
      journalSubject(prior) !== undefined &&
      prior.context.journalEntry !== journal
    ) {
      accountable("independently-published-targets-saved-their-current-rollback-route");
      continue;
    }
    if (firstAtStage && independentlyClaimed(prior, row)) {
      accountable("independent-native-entries-acquired-and-checked-their-common-ancestor");
      continue;
    }
    if (
      a.active &&
      b.active &&
      a.scope !== undefined &&
      b.scope !== undefined &&
      a.scope !== b.scope &&
      !a.holder &&
      !b.holder &&
      a.syncPreparation !== undefined &&
      a.syncPreparation === b.syncPreparation &&
      a.syncConfirmation === undefined &&
      b.syncConfirmation !== undefined &&
      row.kind !== "fetch" &&
      row.kind !== "git"
    ) {
      accountable("confirm-sync-preflight-on-independent-inputs");
      continue;
    }
    const sameCut =
      a.holder === b.holder &&
      a.version === b.version &&
      (a.closure ?? a.unit) === (b.closure ?? b.unit);
    if (
      sameCut &&
      a.active &&
      a.observations &&
      b.active &&
      b.observations &&
      a.scope === b.scope &&
      !(row.kind === "fetch" && !["GET", "HEAD"].includes(row.operation))
    ) {
      accountable("same-observed-scope-checked-separately");
      continue;
    }
    if (
      sameCut &&
      a.active &&
      b.active &&
      row.kind !== "metadata" &&
      a.scope === b.scope &&
      !(row.kind === "fetch" && !["GET", "HEAD"].includes(row.operation))
    ) {
      accountable("same-document-scope-checked-separately");
      continue;
    }
    const during =
      a.mutationIndex !== undefined && b.mutationIndex !== undefined
        ? mutations.slice(a.mutationIndex, b.mutationIndex)
        : [];
    if (
      during.some((write) =>
        row.sources.some(
          (source) =>
            write.targets.some(
              (target) =>
                source === target ||
                (["rename", "rm", "rmdir", "unlink", "mkdir", "symlink", "chmod"].includes(
                  write.operation,
                ) &&
                  parentOf(target, source)),
            ) ||
            (row.kind === "metadata" &&
              ["lstat", "stat"].includes(primitiveOf(row)) &&
              write.changedDirectories?.includes(source)),
        ),
      )
    ) {
      accountable("completed-native-mutation-at-input");
      continue;
    }
    if (acquiredCandidate(prior, row, ordinal)) {
      accountable("entered-independent-locked-verification");
      continue;
    }
    if (
      b.completedHookChildren !== undefined &&
      a.completedHookChildren !== undefined &&
      b.completedHookChildren > a.completedHookChildren &&
      b.owner === "Hook.readEvidence"
    ) {
      accountable("completed-native-hook-child");
      continue;
    }
    const from = a.owner,
      to = b.owner,
      source = row.sources[0];
    const group = JSON.stringify([row.kind, row.operation, source, from, to]);
    const prev = unresolved.get(group);
    if (prev) prev.count++;
    else {
      const previous = prior.ordinals?.filter((order) => order < ordinal).at(-1);
      unresolved.set(group, {
        kind: row.kind,
        operation: row.operation,
        source,
        from,
        to,
        count: 1,
        example: { previous, current: ordinal },
      });
    }
  }
  return {
    counted: events.length,
    causes,
    unresolvedCount: [...unresolved.values()].reduce((total, row) => total + row.count, 0),
    unresolved: [...unresolved.values()].sort((a, b) => b.count - a.count),
    missingOrder: rows.reduce((n, row) => n + (row.count - (row.ordinals?.length ?? 0)), 0),
  };
};

/** Keep the raw repeat ledger. Only individual filesystem metadata probes may await an explanation. */
export const firstWorkRepeatPolicy = (
  scoped: ReturnType<typeof assessFirstWork>,
  all: ReturnType<typeof reconcileFirstWork>,
) => {
  const requiresExplanation = (row: Pick<FirstWorkRow, "kind" | "operation">) =>
    row.kind !== "metadata" || !metadataOperations.has(primitiveOf(row));
  const blockingCount = all.unresolved
    .filter(requiresExplanation)
    .reduce((count, row) => count + row.count, 0);
  const blockingScopedGroups = scoped.repeats.filter(requiresExplanation).length;
  return {
    deferredMetadataCount: all.unresolvedCount - blockingCount,
    deferredScopedMetadataGroups: scoped.repeats.length - blockingScopedGroups,
    blockingCount,
    blockingScopedGroups,
  };
};
