import { getDefaultHighWaterMark } from "node:stream";
import { isLexicallyWithin, type FilePublication } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Semaphore from "effect/Semaphore";
import type * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import {
  admittedFileContent,
  digestUsingPublication,
  digestPublishedText,
  makeTransactionObservationTable,
  nativeInode,
  nativeEntryIdentity,
  preimageDigest,
  wasReadUnderNativeWriteLock,
  type AdmittedFileContent,
} from "../locations/index.js";

/** Compare a restored entry with its independently opened backup. Missing or unreadable
 * entries cannot verify a restoration, including a descendant of an otherwise equal tree. */
export const matchesRestorationSource = Effect.fnUntraced(
  function* (
    fs: FileSystem.FileSystem,
    path: Path.Path,
    target: string,
    backup: string,
    versionedTarget = false,
  ): Effect.fn.Return<boolean, PlatformError> {
    const actual = yield* fs.lstat(target);
    const original = yield* fs.lstat(backup);
    if (actual.type !== original.type) return false;
    if (actual.type === "SymbolicLink")
      return (yield* fs.readLink(target)) === (yield* fs.readLink(backup));
    if (actual.type === "Directory") {
      const names = yield* fs.readDirectory(target);
      const sources = new Set(yield* fs.readDirectory(backup));
      if (names.length !== sources.size || names.some((name) => !sources.has(name))) return false;
      for (const name of names) {
        if (
          !(yield* matchesRestorationSource(
            fs,
            path,
            path.join(target, name),
            path.join(backup, name),
          ))
        )
          return false;
      }
      return true;
    }
    if (actual.type !== "File" || actual.size !== original.size) return false;
    const held = versionedTarget ? yield* admittedFileContent(fs, target) : Option.none();
    if (Option.isSome(held) && held.value.current === undefined) return false;
    const bytes = Option.isSome(held) ? held.value.copyBytes() : yield* fs.readFile(target);
    return Buffer.compare(bytes, yield* fs.readFile(backup)) === 0;
  },
  Effect.catch(() => Effect.succeed(false)),
);

/** Flat entry observations allow one writer's delta to update only its own subtree. */
export type PathState = ReadonlyMap<string, string>;

const publicationIdentity = (info: FileSystem.File.Info): Option.Option<string> =>
  info.type === "File" ? nativeEntryIdentity(info) : Option.none();

/** Record every existing ancestor's live directory identity. A canonical native spelling
 * identifies the spellings of its prefixes. A link at a later prefix must be resolved
 * afresh, including a redirect introduced while this route is being inspected. */
export const observeAncestorRoute = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
) {
  const route = new Map<string, string>();
  let parent = path.dirname(target);
  let canonical = false;
  while (true) {
    const ordinary: Option.Option<FileSystem.File.Info> = canonical
      ? Option.filter(
          yield* fs.lstat(parent).pipe(Effect.option),
          (info) =>
            info.type === "Directory" &&
            Option.isSome(nativeInode(info)) &&
            Option.isSome(info.birthtime),
        )
      : Option.none<FileSystem.File.Info>();
    const observed: Option.Option<FileSystem.File.Info> = Option.isSome(ordinary)
      ? ordinary
      : yield* fs.stat(parent).pipe(
          Effect.map(Option.some),
          Effect.catchIf(
            (failure) => failure.reason._tag === "NotFound",
            () => Effect.succeedNone,
          ),
        );
    if (Option.isSome(observed)) {
      const info = observed.value;
      const physical: string = Option.isSome(ordinary) ? parent : yield* fs.realPath(parent);
      canonical = physical === parent;
      const inode = nativeInode(info);
      route.set(
        parent,
        info.type !== "Directory" || Option.isNone(inode) || Option.isNone(info.birthtime)
          ? "unreadable"
          : `${physical}:${info.dev}:${inode.value}:${info.birthtime.value.getTime()}:${info.mode}`,
      );
    } else {
      canonical = false;
    }
    const next = path.dirname(parent);
    if (next === parent) return route;
    parent = next;
  }
});

/** From a target below the native root, one walk includes both routes. An external
 * spelling must also capture the selected root's own ancestors. */
export const observeNativeRoute = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
  nativeRoot: string,
) {
  const parents = yield* observeAncestorRoute(fs, path, target);
  if (isLexicallyWithin(path, nativeRoot, target)) return parents;
  return new Map([...parents, ...(yield* observeAncestorRoute(fs, path, nativeRoot))]);
});

/**
 * One observation. `root` is the state's `""` value; `bytes` holds the
 * content read for a non-directory root only.
 */
interface EntryObservation {
  readonly root: string;
  readonly state: PathState;
  readonly bytes: Option.Option<Uint8Array>;
  readonly admittedFile?: AdmittedFileContent;
  readonly matchesPublication?: boolean;
}

/** Selects, from a directory's own root value, which of its children are observed. */
type Descent = (root: string) => (child: string) => boolean;

const everyChild: Descent = () => () => true;

const unobservable = (root: string): EntryObservation => ({
  root,
  state: new Map([["", root]]),
  bytes: Option.none(),
});

/** Filesystem reads and native identities are always independent. Serialize only
 * the in-memory byte comparison and digest so simultaneous readers can share it.
 * All ports in a transaction share one native stream buffer of retention. */
const fileDigests = makeTransactionObservationTable(() => {
  const ports = new WeakMap<
    FileSystem.FileSystem,
    Map<string, { bytes: Uint8Array; digest: string }>
  >();
  let remaining = getDefaultHighWaterMark(false);
  const serialize = Semaphore.makeUnsafe(1).withPermit;
  return (
    fs: FileSystem.FileSystem,
    identity: string,
    bytes: Uint8Array,
    compute: Effect.Effect<string>,
  ) =>
    serialize(
      Effect.gen(function* () {
        let entries = ports.get(fs);
        const previous = entries?.get(identity);
        if (previous && Buffer.compare(previous.bytes, bytes) === 0) return previous.digest;
        const digest = yield* compute;
        const added = previous
          ? bytes.byteLength - previous.bytes.byteLength
          : bytes.byteLength + Buffer.byteLength(identity);
        if (added <= remaining) {
          if (!entries) {
            entries = new Map();
            ports.set(fs, entries);
          }
          entries.set(identity, { bytes: Uint8Array.from(bytes), digest });
          remaining -= added;
        }
        return digest;
      }),
    );
});

export type ObservedRegularFile = (file: string, bytes: Uint8Array, digest: string) => void;

interface EntryReadOptions {
  readonly regularFile?: ObservedRegularFile | undefined;
  readonly selectedDocument?: boolean;
  readonly publication?: FilePublication;
}

const observeEntry = Effect.fnUntraced(
  function* (
    fs: FileSystem.FileSystem,
    path: Path.Path,
    target: string,
    descent: Descent,
    options?: EntryReadOptions,
  ): Effect.fn.Return<EntryObservation, PlatformError> {
    const info = yield* fs.lstat(target).pipe(Effect.result);
    if (info._tag === "Failure") {
      return unobservable(info.failure.reason._tag === "NotFound" ? "absent" : "unreadable");
    }
    if (info.success.type === "SymbolicLink")
      return unobservable(`link:${yield* fs.readLink(target)}`);
    const identity = nativeEntryIdentity(info.success);
    if (Option.isNone(identity)) return unobservable("unreadable");
    if (info.success.type !== "Directory") {
      const accepted =
        options?.selectedDocument && info.success.type === "File"
          ? yield* admittedFileContent(fs, target)
          : Option.none();
      const captured = Option.getOrUndefined(accepted);
      // A strong version that moved during the read cannot authorize rollback.
      if (captured !== undefined && captured.current === undefined)
        return unobservable("unreadable");
      const bytes = captured?.copyBytes() ?? (yield* fs.readFile(target));
      // The publication's staged identity and complete intended bytes must both match
      // the current entry before its digest can supply any later receipt or claim.
      const publication = options?.publication;
      const intended = publication?.content;
      const verified =
        publication !== undefined &&
        intended !== undefined &&
        info.success.type === "File" &&
        Option.contains(publicationIdentity(publication.info), identity.value) &&
        Buffer.compare(
          bytes,
          typeof intended === "string" ? Buffer.from(intended, "utf8") : intended,
        ) === 0;
      const compute =
        captured?.sha256 ?? digestUsingPublication(fs, target, bytes, preimageDigest(bytes));
      const select = yield* fileDigests;
      const digest = yield* verified && typeof intended === "string"
        ? digestPublishedText(fs, target, intended)
        : (select?.(fs, identity.value, bytes, compute) ?? compute);
      if (info.success.type === "File") options?.regularFile?.(target, bytes, digest);
      const root = `file:${identity.value}:${digest}`;
      return {
        root,
        state: new Map([["", root]]),
        bytes: Option.some(bytes),
        ...(publication === undefined ? {} : { matchesPublication: verified }),
        ...(captured === undefined ? {} : { admittedFile: captured }),
      };
    }
    const entries = yield* fs.readDirectory(target);
    const root = `directory:${identity.value}`;
    const state = new Map([["", root]]);
    const observed = descent(root);
    for (const entry of entries) {
      if (!observed(entry)) continue;
      const child = yield* observePathState(
        fs,
        path,
        path.join(target, entry),
        options?.regularFile,
      );
      for (const [name, value] of child) state.set(path.join(entry, name), value);
    }
    return { root, state, bytes: Option.none() };
  },
  Effect.catch(() => Effect.succeed(unobservable("unreadable"))),
);

/** Confirm selected workspace documents and an exact native file previously read under its writer lock. */
export const observeRollbackPreimage = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  file: string,
  selectedDocument: boolean,
) =>
  Effect.gen(function* () {
    const confirmed = selectedDocument || (yield* wasReadUnderNativeWriteLock(fs, file));
    return yield* observeEntry(fs, path, file, everyChild, { selectedDocument: confirmed });
  });

export const observePathState = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
  regularFile?: ObservedRegularFile,
): Effect.Effect<PathState> =>
  observeEntry(fs, path, target, everyChild, { regularFile }).pipe(
    Effect.map(({ state }) => state),
  );

/**
 * Independently match a publisher's staged identity and bytes against the actual entry.
 */
export const observePublishedFile = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
  publication: FilePublication,
) => observeEntry(fs, path, target, everyChild, { publication });

/**
 * The root value `observePathState` would report, observed the same way —
 * a directory is still listed — without visiting any child.
 */
export const observePathEntry = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
): Effect.Effect<string> =>
  observeEntry(fs, path, target, () => () => false).pipe(Effect.map(({ root }) => root));

/**
 * `observePathState`, except that a directory whose root value equals
 * `whenRoot` (or any directory when `whenRoot` is omitted) does not observe
 * its direct child `excludedChild`. For a caller that reads that subtree
 * itself within the same boundary; every other child is observed in full.
 */
export const observePathStateExcept = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
  excludedChild: string,
  whenRoot?: string,
): Effect.Effect<PathState> =>
  observeEntry(fs, path, target, (root) =>
    whenRoot === undefined || root === whenRoot ? (child) => child !== excludedChild : () => true,
  ).pipe(Effect.map(({ state }) => state));

/**
 * Materialized content of regular directories. File identity, directory permissions and
 * non-executable permission bits do not change package content. Links need containment
 * validation by the strict tree reader, so leave them with that reader.
 */
export const regularDirectoryContents = (state: PathState): Option.Option<PathState> => {
  if (!state.get("")?.startsWith("directory:")) return Option.none();
  const content = new Map<string, string>();
  for (const [relative, value] of state) {
    if (value.startsWith("directory:")) {
      content.set(relative, "directory");
      continue;
    }
    const parts = value.split(":");
    const mode = Number(parts[4]);
    const digest = parts[5];
    if (parts[0] !== "file" || (mode & 0o170000) !== 0o100000 || digest === undefined)
      return Option.none();
    content.set(relative, `file:${mode & 0o111}:${digest}`);
  }
  return Option.some(content);
};

export const equalPathStates = (left: PathState, right: PathState): boolean =>
  left.size === right.size &&
  [...left].every(([key, value]) => value !== "unreadable" && right.get(key) === value);

/** File content may differ while its original directory entry remains intact. */
export const sameRootEntry = (left: PathState, right: PathState): boolean => {
  const before = left.get("");
  const after = right.get("");
  if (before === undefined || after === undefined) return false;
  if (before.startsWith("directory:")) return before === after;
  if (!before.startsWith("file:") || !after.startsWith("file:")) return false;
  return before.slice(0, before.lastIndexOf(":")) === after.slice(0, after.lastIndexOf(":"));
};

/** Update only the observed writer's subtree; unrelated foreign siblings stay detectable. */
export const replacePathState = (
  path: Path.Path,
  previous: PathState,
  relative: string,
  next: PathState,
): PathState => {
  if (relative === "") return next;
  const updated = new Map(
    [...previous].filter(
      ([name]) => name !== relative && !name.startsWith(`${relative}${path.sep}`),
    ),
  );
  if (next.get("") !== "absent") {
    for (const [name, value] of next) updated.set(path.join(relative, name), value);
  }
  return updated;
};
