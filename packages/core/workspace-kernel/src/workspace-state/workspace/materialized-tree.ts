import { isNotFound } from "@agentxm/host-primitives";
import * as Result from "effect/Result";
import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import { makeWorkspaceObservation, makeWorkspaceValueObservation } from "../../operations/index.js";
import { selectedFrameReader } from "./verified-file-reads.js";
import { validateContainedLink } from "../../locations/index.js";
import * as crypto from "node:crypto";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type { SourceHash } from "@agentxm/extension-model/unstable/sources/source-hash";
import {
  capturedPackageContentHash,
  framePackageContentEntry,
  hashPackageFrames,
} from "./package-hash.js";

const TREE_INTEGRITY_PREFIX = "sha256-tree-v2:";

export const TreeIntegritySchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(/^sha256-tree-v2:[0-9a-f]{64}(?![\s\S])/u, {
      message: "Expected a sha256-tree-v2 materialized-tree digest",
    }),
  ),
  Schema.brand("TreeIntegrity"),
).annotate({
  identifier: "TreeIntegrity",
  description:
    "Strict SHA-256 integrity of paths, entry kinds, file bytes, executable bits, and contained link targets using AXM materialized-tree framing v2.",
});

export type TreeIntegrity = Schema.Schema.Type<typeof TreeIntegritySchema>;

const decodeTreeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema);

/**
 * A materialized package tree failed strict integrity walking: unreadable,
 * unsafe, colliding, or unsupported entries. `reason` carries the walk's fact
 * sentence.
 */
export class MaterializedTreeInvalid extends Data.TaggedError("MaterializedTreeInvalid")<{
  readonly root: string;
  readonly reason: string;
  readonly category?: "conflict";
  readonly cause?: unknown;
}> {}

const treeError = (root: string, reason: string, cause?: unknown): MaterializedTreeInvalid =>
  new MaterializedTreeInvalid({ root, reason, ...(cause === undefined ? {} : { cause }) });

/** Portable path grammar shared by the strict walker and already-observed regular trees. */
const materializedPathProblem = (
  entry: string,
  relativePath: string,
  caseFoldedPaths: Map<string, string>,
) => {
  if (
    entry.length === 0 ||
    entry === "." ||
    entry === ".." ||
    entry.includes("/") ||
    entry.includes("\\")
  ) {
    return `unsafe path segment ${JSON.stringify(entry)}`;
  }
  if (relativePath.startsWith("/") || relativePath.split("/").includes("..")) {
    return `unsafe relative path ${JSON.stringify(relativePath)}`;
  }
  const folded = relativePath.normalize("NFC").toLocaleLowerCase("en-US");
  const colliding = caseFoldedPaths.get(folded);
  if (colliding !== undefined && colliding !== relativePath) {
    return `case-fold collision between ${JSON.stringify(colliding)} and ${JSON.stringify(relativePath)}`;
  }
  caseFoldedPaths.set(folded, relativePath);
  return undefined;
};

/** The native journal already identified these paths as regular files and directories. */
export const validMaterializedRegularTreePaths = (
  names: Iterable<string>,
  separator: string,
): boolean => {
  const folded = new Map<string, string>();
  for (const name of names) {
    if (name === "") continue;
    const pieces = name.split(separator);
    if (
      materializedPathProblem(pieces[pieces.length - 1] ?? "", pieces.join("/"), folded) !==
      undefined
    )
      return false;
  }
  return true;
};

const frame = (hash: crypto.Hash, bytes: Uint8Array): void => {
  const length = Buffer.alloc(8);
  length.writeBigUInt64BE(BigInt(bytes.byteLength));
  hash.update(length);
  hash.update(bytes);
};

type MaterializedEntry =
  | {
      readonly kind: "file";
      readonly relativePath: string;
      readonly absolutePath: string;
      readonly executable: number;
    }
  | { readonly kind: "directory"; readonly relativePath: string }
  | { readonly kind: "symlink"; readonly relativePath: string; readonly target: string };

/** One walked entry with the payload bytes its package content frame carries. */
interface PackageContentEntry {
  /** `directory`, `symlink`, or `file:<executable bits>`. */
  readonly kind: string;
  readonly relativePath: string;
  readonly payload: Uint8Array;
}

/**
 * The strict walk and digest. When `retainPayloads` is set, each hashed entry
 * also comes back with the bytes it was hashed from, for one caller to frame
 * a second digest without reading the tree again. When `retainText` names the
 * exact path the walk reads a regular file at, that file's bytes also come
 * back decoded as `readFileString` decodes them, unless decoding fails. When
 * `captureWalk` is set, the walk also comes back as it observed it.
 */
const strictTreeDigest = (
  root: string,
  {
    retainPayloads,
    retainText,
    captureWalk,
    shareComplete,
    inspect,
  }: {
    readonly retainPayloads?: boolean;
    readonly retainText?: ReadonlySet<string>;
    readonly captureWalk?: boolean;
    readonly shareComplete?: boolean;
    readonly inspect?: (
      file: string,
      info: FileSystem.File.Info,
    ) => Effect.Effect<void, MaterializedTreeInvalid>;
  } = {},
): Effect.Effect<
  {
    readonly integrity: TreeIntegrity;
    readonly entries: ReadonlyArray<PackageContentEntry>;
    readonly texts?: ReadonlyMap<string, string>;
    readonly walk?: CapturedTreeWalk;
  },
  MaterializedTreeInvalid,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const files: MaterializedEntry[] = [];
    const caseFoldedPaths = new Map<string, string>();
    const captured =
      captureWalk === true
        ? {
            names: new Map<string, ReadonlyArray<string>>(),
            facts: new Map<string, Map<string, WalkedEntryFacts>>(),
            bytes: new Map<string, Uint8Array>(),
          }
        : undefined;
    // Captured listings are keyed as a platform-joined relative directory.
    const listingKey = (relativeDirectory: string) =>
      relativeDirectory === "" ? "" : path.join(...relativeDirectory.split("/"));

    const walk = (
      directory: string,
      relativeDirectory: string,
    ): Effect.Effect<void, MaterializedTreeInvalid, FileSystem.FileSystem | Path.Path> =>
      Effect.gen(function* () {
        const entries = yield* fs
          .readDirectory(directory)
          .pipe(
            Effect.mapError((cause) =>
              treeError(root, `cannot read ${relativeDirectory || "."}`, cause),
            ),
          );
        const ordered = [...entries].sort((left, right) => left.localeCompare(right, "en"));
        const listedFacts = new Map<string, WalkedEntryFacts>();
        if (captured !== undefined) {
          captured.names.set(listingKey(relativeDirectory), Object.freeze([...entries]));
          captured.facts.set(listingKey(relativeDirectory), listedFacts);
        }
        for (const entry of ordered) {
          const relativePath =
            relativeDirectory.length === 0 ? entry : `${relativeDirectory}/${entry}`;
          const problem = materializedPathProblem(entry, relativePath, caseFoldedPaths);
          if (problem !== undefined) return yield* treeError(root, problem);

          const absolutePath = path.join(directory, entry);
          const info = yield* fs
            .lstat(absolutePath)
            .pipe(
              Effect.mapError((cause) => treeError(root, `cannot inspect ${relativePath}`, cause)),
            );
          if (inspect !== undefined) yield* inspect(absolutePath, info);
          if (info.type === "SymbolicLink") {
            const target = yield* fs
              .readLink(absolutePath)
              .pipe(
                Effect.mapError((cause) =>
                  treeError(root, `cannot read symlink: ${relativePath}`, cause),
                ),
              );
            yield* validateContainedLink(root, absolutePath, target).pipe(
              Effect.mapError((cause) => treeError(root, `unsafe symlink: ${relativePath}`, cause)),
            );
            if (captured !== undefined)
              listedFacts.set(entry, Object.freeze({ kind: "link", target, mode: info.mode }));
            files.push({ kind: "symlink", relativePath, target });
            continue;
          }
          if (captured !== undefined)
            listedFacts.set(
              entry,
              Object.freeze({ kind: "entry", type: info.type, mode: info.mode }),
            );
          if (info.type === "Directory") {
            files.push({ kind: "directory", relativePath });
            yield* walk(absolutePath, relativePath);
          } else if (info.type === "File") {
            files.push({
              kind: "file",
              relativePath,
              absolutePath,
              executable: info.mode & 0o111,
            });
          } else {
            return yield* treeError(root, `unsupported filesystem entry: ${relativePath}`);
          }
        }
      });

    const entries: PackageContentEntry[] = [];
    const texts = retainText === undefined ? undefined : new Map<string, string>();
    const retain = (kind: string, relativePath: string, payload: Uint8Array): void => {
      if (retainPayloads) entries.push({ kind, relativePath, payload });
    };
    let collected = false;
    const confirmed = yield* selectedFrameReader(root);
    const collect = (append?: (bytes: Uint8Array, fileVersion?: number | null) => void) => {
      let payloadBytes = 0;
      let hashedEntries = 0;
      return Effect.gen(function* () {
        yield* walk(root, "");
        files.sort((left, right) => left.relativePath.localeCompare(right.relativePath, "en"));
        append?.(Buffer.from("agentxm-materialized-tree"));
        append?.(Buffer.from("2"));
        for (const file of files) {
          hashedEntries += 1;
          append?.(Buffer.from(file.kind));
          append?.(Buffer.from(file.relativePath, "utf8"));
          if (file.kind === "directory") {
            retain("directory", file.relativePath, new Uint8Array());
            continue;
          }
          if (file.kind === "symlink") {
            const target = Buffer.from(file.target, "utf8");
            payloadBytes += target.byteLength;
            append?.(target);
            retain("symlink", file.relativePath, new TextEncoder().encode(file.target));
            continue;
          }
          append?.(Buffer.from(String(file.executable)));
          const selected = yield* (
            confirmed === undefined
              ? fs
                  .readFile(file.absolutePath)
                  .pipe(Effect.map((bytes) => ({ bytes, version: undefined })))
              : confirmed.read(file.absolutePath)
          ).pipe(
            Effect.mapError((cause) => treeError(root, `cannot read ${file.relativePath}`, cause)),
          );
          const content = selected.bytes;
          payloadBytes += content.byteLength;
          append?.(content, selected.version ?? null);
          retain(`file:${file.executable}`, file.relativePath, content);
          // A distribution never reads Git administration, so its bytes are not kept.
          if (captured !== undefined && !file.relativePath.split("/").includes(".git"))
            captured.bytes.set(file.relativePath, content);
          if (texts !== undefined && retainText?.has(file.absolutePath) === true) {
            const text = decodedText(content);
            if (text !== undefined) texts.set(file.absolutePath, text);
          }
        }
        collected = true;
      }).pipe(
        Effect.ensuring(
          Effect.suspend(() =>
            annotateWork({
              "axm.work.count": append === undefined ? 0 : hashedEntries,
              "axm.work.bytes": append === undefined ? 0 : payloadBytes,
            }),
          ),
        ),
      );
    };
    const digest = Effect.gen(function* () {
      if (confirmed === undefined) {
        const hash = crypto.createHash("sha256");
        yield* collect((bytes) => frame(hash, bytes));
        return decodeTreeIntegrity(`${TREE_INTEGRITY_PREFIX}${hash.digest("hex")}`);
      }
      // Files are already retained by the content confirmation. Keep only their version
      // identities and the selected names, kinds, modes and links as the reusable input.
      const frames: Uint8Array[] = [];
      const inputs: (string | number | null)[] = [];
      yield* collect((bytes, version) => {
        frames.push(bytes);
        inputs.push(version === undefined ? Buffer.from(bytes).toString("hex") : version);
      });
      const key = inputs.includes(null) ? undefined : JSON.stringify(inputs);
      const previous = confirmed.treeFrames.get(root);
      if (key !== undefined && previous?.key === key) {
        yield* annotateWork({ "axm.work.count": 0, "axm.work.bytes": 0 });
        return decodeTreeIntegrity(previous.digest);
      }
      const hash = crypto.createHash("sha256");
      for (const bytes of frames) frame(hash, bytes);
      const result = decodeTreeIntegrity(`${TREE_INTEGRITY_PREFIX}${hash.digest("hex")}`);
      if (key !== undefined) confirmed.treeFrames.set(root, { key, digest: result });
      return result;
    });
    const integrity = yield* shareComplete ? observedIntegrity(root, digest) : digest;
    // A completed digest may predate the caller's demand for payloads. Read those
    // requested facts through the same port without reframing or hashing the stream.
    if (!collected && (retainPayloads || retainText !== undefined || captureWalk === true))
      yield* collect();
    return {
      integrity,
      entries,
      ...(texts === undefined ? {} : { texts }),
      ...(captured === undefined
        ? {}
        : {
            walk: Object.freeze({
              names: (relativeDirectory: string) => captured.names.get(relativeDirectory),
              facts: (relativeDirectory: string, name: string) =>
                captured.facts.get(relativeDirectory)?.get(name),
              bytes: (relativePath: string) => {
                // A copy: a Node buffer's `slice` would share the read bytes.
                const read = captured.bytes.get(relativePath);
                return read === undefined ? undefined : new Uint8Array(read);
              },
            }),
          }),
    };
  });

/** What a strict walk observed of one listed entry, without following it. */
type WalkedEntryFacts = Pick<FileSystem.File.Info, "mode"> &
  (
    | { readonly kind: "link"; readonly target: string }
    | { readonly kind: "entry"; readonly type: FileSystem.File.Info["type"] }
  );

/**
 * One strict walk of a tree as it observed it: each directory's names in
 * listing order, keyed by the directory's path relative to the root ("" for
 * the root, joined with the platform separator), what it observed of each
 * entry, and a copy of the bytes it read of each regular file outside Git
 * administration, by its "/"-joined relative path.
 */
export interface CapturedTreeWalk {
  readonly names: (relativeDirectory: string) => ReadonlyArray<string> | undefined;
  readonly facts: (relativeDirectory: string, name: string) => WalkedEntryFacts | undefined;
  readonly bytes: (relativePath: string) => Uint8Array | undefined;
}

/**
 * The strict walk of `computeMaterializedTreeIntegrity`, also returning the
 * walk as it observed it, for one caller that digests the same tree again
 * within the same read phase. Its failures, their order and its work
 * observation are those of `computeMaterializedTreeIntegrity`.
 */
export const computeMaterializedTreeIntegrityWalking = (
  root: string,
): Effect.Effect<
  { readonly integrity: TreeIntegrity; readonly walk: Option.Option<CapturedTreeWalk> },
  MaterializedTreeInvalid,
  FileSystem.FileSystem | Path.Path
> =>
  strictTreeDigest(root, { captureWalk: true, shareComplete: true }).pipe(
    Effect.map(({ integrity, walk }) => ({ integrity, walk: Option.fromUndefinedOr(walk) })),
    (effect) => withWork("axm.hash.materialized-tree", effect),
  );

/** The text `readFileString` without an encoding yields for `bytes`, or `undefined` where it fails. */
const decodedText = (bytes: Uint8Array): string | undefined => {
  try {
    return new TextDecoder().decode(bytes);
  } catch {
    return undefined;
  }
};

/** Text of regular files one strict walk read, by the exact path it read them at. */
export interface WalkedFileText {
  /** Computed only when the validated package requests the content identity of this same walk. */
  readonly contentHash?: Effect.Effect<SourceHash>;

  /** The decoded text of the regular file the walk read at exactly `absolutePath`, if any. */
  readonly text: (absolutePath: string) => Option.Option<string>;
}

/**
 * The strict walk of `computeMaterializedTreeIntegrity`, also keeping the
 * text of the regular files it reads at exactly the paths in `readPaths`,
 * each joined from `root` with the same path service. Its failures, their
 * order and its work observation are those of
 * `computeMaterializedTreeIntegrity`. A path that is a link, a directory, or
 * absent under that exact spelling has no text; the text stays local to the
 * returned lookup.
 */
export const computeMaterializedTreeIntegrityReading = (
  root: string,
  readPaths: ReadonlyArray<string> | "package-content",
): Effect.Effect<
  { readonly integrity: TreeIntegrity; readonly read: WalkedFileText },
  MaterializedTreeInvalid,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const wholePackage = readPaths === "package-content";
    const walked = yield* strictTreeDigest(root, {
      ...(wholePackage ? { retainPayloads: true } : { retainText: new Set(readPaths) }),
      shareComplete: true,
    });
    if (!wholePackage)
      return {
        integrity: walked.integrity,
        read: Object.freeze({
          text: (absolute: string) => Option.fromUndefinedOr(walked.texts?.get(absolute)),
        }),
      };
    const path = yield* Path.Path;
    const bytes = new Map(
      walked.entries
        .filter((entry) => entry.kind.startsWith("file:"))
        .map((entry) => [path.join(root, entry.relativePath), entry.payload] as const),
    );
    const contentHash = yield* capturedPackageContentHash(
      root,
      packageContentHashOf(walked.integrity, walked.entries),
    );
    return {
      integrity: walked.integrity,
      read: Object.freeze({
        contentHash,
        text: (absolute: string) => {
          const retained = bytes.get(absolute);
          return Option.fromUndefinedOr(retained === undefined ? undefined : decodedText(retained));
        },
      }),
    };
  }).pipe((effect) => withWork("axm.hash.materialized-tree", effect));

export const preservePackageAdvice =
  "Check ownership first. Preserve the whole installed directory and move it aside before running axm sync in the same scope. See axm help workspace-state.";

/** Check the live installed tree before removing it. Its digest covers content
 * and executable bits. File links and permission changes require the actual
 * entries from this walk, even if an earlier read confirmed the same digest. */
export const verifyPackageRemoval = (
  root: string,
  accepted: { readonly treeIntegrity: TreeIntegrity } | undefined,
  replacement?: { readonly source: string } | { readonly staged: string },
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const refuse = (reason: string, cause?: unknown) =>
      new MaterializedTreeInvalid({
        root,
        category: "conflict",
        reason: `${reason}. ${preservePackageAdvice}`,
        cause,
      });
    const current = yield* Effect.result(fs.lstat(root));
    if (Result.isFailure(current)) {
      if (isNotFound(current.failure)) return;
      return yield* refuse("Cannot inspect installed package", current.failure);
    }
    if (current.success.type !== "Directory" || accepted === undefined)
      return yield* refuse("Cannot establish ownership of this directory");
    // Only descend into matching directories. A staged symlink must never
    // redirect a probe of one of the previous directory's children.
    const directories = new Set<string>();
    const inspect = (file: string, info: FileSystem.File.Info) =>
      Effect.gen(function* () {
        if (info.type !== "Directory" && !Option.contains(info.nlink, 1n))
          return yield* refuse(`Cannot replace linked entry ${file}`);
        if (
          replacement === undefined ||
          info.type === "SymbolicLink" ||
          (file !== root && !directories.has(path.dirname(file)))
        )
          return;
        const proposed = "staged" in replacement ? replacement.staged : replacement.source;
        const next = yield* Effect.result(fs.lstat(path.join(proposed, path.relative(root, file))));
        if (Result.isFailure(next)) {
          if (isNotFound(next.failure)) return;
          return yield* refuse("Cannot inspect replacement content", next.failure);
        }
        if (next.success.type !== info.type) return;
        if (info.type === "Directory") {
          directories.add(file);
          // Copy preserves file modes. Directories are created under the
          // host's umask, so only staging can establish their actual modes.
          if ("source" in replacement) return;
        }
        const mask = info.type === "Directory" ? 0o777 : 0o666;
        if ((next.success.mode & ~info.mode & mask) !== 0)
          return yield* refuse(`Replacement would widen permissions on ${file}`);
      });

    yield* inspect(root, current.success);
    const { integrity } = yield* withWork(
      "axm.hash.materialized-tree",
      strictTreeDigest(root, { inspect }),
    ).pipe(
      Effect.mapError((cause) =>
        cause.category === "conflict" ? cause : refuse(cause.reason, cause),
      ),
    );
    if (integrity !== accepted.treeIntegrity)
      return yield* refuse("Installed content differs from the accepted package");
  });

/** Strict digest of the complete package. */
export const computeMaterializedTreeIntegrity = (
  root: string,
): Effect.Effect<TreeIntegrity, MaterializedTreeInvalid, FileSystem.FileSystem | Path.Path> =>
  strictTreeDigest(root).pipe(
    Effect.map(({ integrity }) => integrity),
    (effect) => withWork("axm.hash.materialized-tree", effect),
  );

const observedIntegrity = makeWorkspaceObservation<TreeIntegrity, MaterializedTreeInvalid>();

/** The complete strict digest shared by stable readers of the same materialized root. */
export const observeMaterializedTreeIntegrity = (root: string) =>
  observedIntegrity(root, computeMaterializedTreeIntegrity(root));

/**
 * Package content order: each directory's entries in code-unit order, each
 * directory followed by its descendants. Comparing paths segment by segment
 * yields exactly that depth-first order.
 */
const byPackagePathOrder = (left: PackageContentEntry, right: PackageContentEntry): number => {
  const leftSegments = left.relativePath.split("/");
  const rightSegments = right.relativePath.split("/");
  for (let index = 0; index < Math.min(leftSegments.length, rightSegments.length); index += 1) {
    const leftSegment = leftSegments[index] ?? "";
    const rightSegment = rightSegments[index] ?? "";
    if (leftSegment < rightSegment) return -1;
    if (leftSegment > rightSegment) return 1;
  }
  return leftSegments.length - rightSegments.length;
};

// The strict digest covers every input to the advisory framing. An independently
// verified identical tree therefore has the same advisory result, including when
// it has moved from staging to its canonical name. No path or payload is retained.
const contentForIntegrity = makeWorkspaceValueObservation<SourceHash>("selected-live-input");

/** The advisory framing of the entries of this successfully completed strict walk. */
const packageContentHashOf = (
  integrity: TreeIntegrity,
  entries: ReadonlyArray<PackageContentEntry>,
) =>
  contentForIntegrity(
    integrity,
    Effect.suspend(() => {
      const hash = crypto.createHash("sha256");
      let byteCount = 0;
      for (const entry of [...entries].sort(byPackagePathOrder)) {
        byteCount += entry.payload.byteLength;
        framePackageContentEntry(hash, entry.kind, entry.relativePath, entry.payload);
      }
      return annotateWork({ "axm.work.bytes": byteCount, "axm.work.count": entries.length }).pipe(
        Effect.andThen(hashPackageFrames(hash.digest("hex"))),
      );
    }).pipe((effect) => withWork("axm.hash.package", effect)),
  );

/**
 * The materialized-tree integrity and the package content hash of one root,
 * from one strict walk and one read of each file. The strict walk's failures
 * and their order are those of `computeMaterializedTreeIntegrity`; once it has
 * succeeded, the package hash equals `computePackageContentHash` of the same
 * bytes. The read bytes stay local to this call.
 */
export const computeMaterializedTreeDigests = (
  root: string,
): Effect.Effect<
  { readonly treeIntegrity: TreeIntegrity; readonly contentHash: SourceHash },
  MaterializedTreeInvalid,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const walked = yield* strictTreeDigest(root, {
      retainPayloads: true,
      shareComplete: true,
    }).pipe((effect) => withWork("axm.hash.materialized-tree", effect));
    return {
      treeIntegrity: walked.integrity,
      contentHash: yield* Effect.flatten(
        capturedPackageContentHash(root, packageContentHashOf(walked.integrity, walked.entries)),
      ),
    };
  });

/**
 * The strict walk of `computeMaterializedTreeIntegrity`, for a caller that
 * judges the walked tree against the `expected` integrity. When `frame` is
 * set and the walked integrity is the expected one, the package content hash
 * of the same bytes is framed as `computeMaterializedTreeDigests` frames it;
 * otherwise no package hash is framed and no bytes are kept. The walk's
 * failures are those of `computeMaterializedTreeIntegrity`, and the read
 * bytes stay local to this call.
 */
export const computeMaterializedTreeDigestsMatching = (
  root: string,
  expected: TreeIntegrity,
  frame: boolean,
): Effect.Effect<
  { readonly treeIntegrity: TreeIntegrity; readonly contentHash: Option.Option<SourceHash> },
  MaterializedTreeInvalid,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const walked = yield* strictTreeDigest(root, {
      retainPayloads: frame,
      shareComplete: true,
    }).pipe((effect) => withWork("axm.hash.materialized-tree", effect));
    return {
      treeIntegrity: walked.integrity,
      contentHash:
        frame && walked.integrity === expected
          ? Option.some(
              yield* Effect.flatten(
                capturedPackageContentHash(
                  root,
                  packageContentHashOf(walked.integrity, walked.entries),
                ),
              ),
            )
          : Option.none<SourceHash>(),
    };
  });
