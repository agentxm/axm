import {
  observeNativeContainerMembership,
  selectDirectoryListings,
  type NativeDirectoryNames,
} from "./directory-listings.js";
/** Finite physical observations for one read phase, never mutation authority. */
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import {
  CanonicalNativePath,
  delegateCanonicalNativePath,
  selectedRootSpelling,
  NativeLocationError,
  NativeResolutionRoot,
  resolveNativeEntry,
  resolveNativeEntryForDirectories,
  resolveNativeReferent,
  resolveNativeReferentStatus,
  type NativeEntryAddress,
} from "./native-address.js";

/** Inside a finite native selection, resolve each exact spelling once with its original port. */
const shareSelectedRead = <A, E, R>(read: (target: string) => Effect.Effect<A, E, R>) => {
  const entries = new Map<string, Effect.Effect<A, E, R>>();
  return (target: string) =>
    Effect.gen(function* () {
      const previous = entries.get(target);
      if (previous !== undefined) return yield* previous;
      const observed = yield* Effect.cached(read(target));
      entries.set(target, observed);
      return yield* observed;
    });
};

/** Consecutive directory grouping and selected entry resolution can use the same
 * physical spelling during one native inventory. A later inventory reopens it. */
export const withNativeLocationSpellings = <A, E, R>(body: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const canonical = yield* CanonicalNativePath;
    if (canonical?.fileSystem !== fs || (yield* NativeResolutionRoot) !== undefined)
      return yield* body;
    let spellings: typeof canonical | undefined = shareSelectedRead(canonical);
    const read = (target: string) =>
      Effect.gen(function* () {
        // A nested finite capture rebinds its canonical reader to its own filesystem
        // wrapper. It delegates to this port under the filesystem that supplied it.
        if (
          spellings === undefined ||
          Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem)) !== fs ||
          Option.getOrUndefined(yield* Effect.serviceOption(Path.Path)) !== path
        )
          return yield* canonical(target);
        return yield* spellings(target);
      });
    return yield* body.pipe(
      Effect.provideService(
        CanonicalNativePath,
        delegateCanonicalNativePath(canonical, fs, fs, read),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          spellings = undefined;
        }),
      ),
    );
  });

export interface NativeLocationSet {
  /** Only exact missing referents established by this finite physical capture. */
  readonly isAbsentReferent?: (target: string) => boolean;
  readonly entry: (target: string) => Effect.Effect<NativeEntryAddress, NativeLocationError>;
  readonly referent: (target: string) => Effect.Effect<string, NativeLocationError>;
}

/**
 * Resolve a finite requested set and its direct link targets. Identical filesystem
 * reads and canonical spellings are shared only while capturing this set, including
 * failed observations. Neither the adapters nor their caches escape. A new read
 * phase must capture a new set; settlement and write admission keep using live
 * resolution.
 */
export const captureNativeLocationSet = (targets: {
  /** The physical owner of a finite set of optional native config or agent paths. */
  readonly workspaceRoot?: string;
  readonly entries?: ReadonlyArray<string>;
  /** Immediately observed ordinary directories that may also be direct link targets. */
  readonly linkedDirectories?: ReadonlySet<string>;
  /** Successful directory listings just taken by this reader to identify its entries. */
  readonly listedDirectories?: ReadonlyMap<string, NativeDirectoryNames>;
  readonly referents?: ReadonlyArray<string>;
  /** Inventory consumers need a presence answer, never a future physical address for an absent referent. */
  readonly existingReferentsOnly?: boolean;
}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root =
      targets.workspaceRoot === undefined ? undefined : path.resolve(targets.workspaceRoot);
    let rootNames: readonly string[] | undefined;
    const listedDirectories =
      targets.listedDirectories && (yield* selectDirectoryListings(targets.listedDirectories));
    const readDirectory = shareSelectedRead((target) => {
      const listed =
        (target === root ? rootNames : undefined) ?? listedDirectories?.get(target)?.names;
      return listed === undefined ? fs.readDirectory(target) : Effect.succeed([...listed]);
    });
    const capturedFileSystem = {
      ...fs,
      readDirectory: (target, options) =>
        options === undefined ? readDirectory(target) : fs.readDirectory(target, options),
      readLink: shareSelectedRead((target) => fs.readLink(target)),
      stat: shareSelectedRead((target) => fs.stat(target)),
      lstat: shareSelectedRead((target) => fs.lstat(target)),
      realPath: shareSelectedRead((target) => fs.realPath(target)),
    } satisfies FileSystem.FileSystem;
    const canonical = yield* CanonicalNativePath;
    const capturedCanonical =
      canonical &&
      shareSelectedRead((target) =>
        canonical(target).pipe(Effect.provideService(FileSystem.FileSystem, fs)),
      );
    const selectedCanonical = selectedRootSpelling(
      delegateCanonicalNativePath(canonical, fs, capturedFileSystem, capturedCanonical),
      capturedFileSystem,
      root === undefined ? undefined : { directory: root, path },
    );
    const captured = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(
        Effect.provideService(FileSystem.FileSystem, capturedFileSystem),
        Effect.provideService(CanonicalNativePath, selectedCanonical),
      );
    const linked = targets.linkedDirectories;
    const readEntry = linked?.size
      ? (target: string) => resolveNativeEntryForDirectories(target, linked)
      : resolveNativeEntry;
    const entries = new Map<string, Result.Result<NativeEntryAddress, NativeLocationError>>();
    const requestedEntries = [
      ...new Set((targets.entries ?? []).map((target) => path.resolve(target))),
    ];
    const requestedReferents = [
      ...new Set((targets.referents ?? []).map((target) => path.resolve(target))),
    ];
    const missingParents = new Map<string, string>();
    const absentReferents = new Set<string>();
    const requestedEntry = new Set(requestedEntries);
    const requestedReferent = new Set(requestedReferents);
    if (root !== undefined) {
      const recordMissing = (directory: string, absent: ReadonlySet<string>) => {
        for (const target of absent) {
          if (targets.existingReferentsOnly && requestedReferent.has(target))
            absentReferents.add(target);
          if (!targets.existingReferentsOnly || requestedEntry.has(target))
            missingParents.set(target, directory);
        }
      };
      const membership = yield* observeNativeContainerMembership(root, [
        ...requestedEntries,
        ...requestedReferents,
      ]);
      rootNames = membership.names;
      recordMissing(root, membership.absent);
      // Missing siblings share their physical parent. A live no-follow status
      // distinguishes an absent leaf from an existing or dangling file link.
      const topLevel = new Set(rootNames);
      for (const [directory, siblings] of Object.entries(
        Arr.groupBy(requestedReferents, path.dirname),
      )) {
        if (
          siblings.length <= 1 ||
          path.dirname(directory) !== root ||
          !topLevel.has(path.basename(directory))
        )
          continue;
        const absent = new Set<string>();
        for (const file of siblings) {
          const info = yield* capturedFileSystem.lstat(file).pipe(Effect.result);
          if (Result.isFailure(info) && info.failure.reason._tag === "NotFound") absent.add(file);
        }
        recordMissing(directory, absent);
      }
    }
    const captureEntry = (target: string, missing?: string) =>
      Effect.gen(function* () {
        const result =
          missing === undefined
            ? yield* captured(readEntry(target)).pipe(Effect.result)
            : Result.succeed<NativeEntryAddress>({
                lexicalPath: target,
                entryPath: missing,
                referentPath: missing,
                kind: "absent",
                linkTarget: undefined,
                device: undefined,
                inode: undefined,
                links: undefined,
              });
        entries.set(target, result);
        if (Result.isSuccess(result) && !entries.has(result.success.entryPath))
          entries.set(result.success.entryPath, result);
      });
    const referents = new Map<
      string,
      Result.Result<
        Effect.Success<ReturnType<typeof resolveNativeReferentStatus>>,
        NativeLocationError
      >
    >();
    const captureReferent = (target: string, missing?: string) =>
      Effect.gen(function* () {
        referents.set(
          target,
          missing === undefined
            ? yield* captured(resolveNativeReferentStatus(target)).pipe(Effect.result)
            : Result.succeed({ path: missing, absent: true }),
        );
      });
    // Resolve present native inputs first. Their host-spelled descendants can
    // establish a physical parent for future addresses within this same capture.
    for (const target of requestedEntries)
      if (!missingParents.has(target)) yield* captureEntry(target);
    for (const target of requestedReferents)
      if (!missingParents.has(target) && !absentReferents.has(target))
        yield* captureReferent(target);
    for (const [directory, members] of Object.entries(
      Arr.groupBy([...missingParents], ([, parent]) => parent),
    )) {
      const parent = yield* captured(resolveNativeReferent(directory)).pipe(Effect.option);
      for (const [target] of members) {
        const missing = Option.isSome(parent)
          ? path.join(parent.value, path.relative(directory, target))
          : undefined;
        if (requestedEntry.has(target)) yield* captureEntry(target, missing);
        if (requestedReferent.has(target) && !absentReferents.has(target))
          yield* captureReferent(target, missing);
      }
    }
    // Ownership can inspect the immediate target without following a foreign chain.
    for (const target of requestedEntries) {
      const result = entries.get(target);
      if (result === undefined || Result.isFailure(result)) continue;
      const address = result.success;
      if (address.kind !== "symlink" || address.linkTarget === undefined) continue;
      const immediate = path.resolve(path.dirname(address.entryPath), address.linkTarget);
      if (entries.has(immediate)) continue;
      entries.set(immediate, yield* captured(readEntry(immediate)).pipe(Effect.result));
    }
    const missing = (target: string) =>
      Effect.fail(
        new NativeLocationError({
          target,
          reason: "unreadable",
          cause: "The path was not included in this native observation phase",
        }),
      );
    return {
      entry: (target) => {
        const observed = entries.get(path.resolve(target));
        return observed === undefined ? missing(target) : Effect.fromResult(observed);
      },
      referent: (target) => {
        const observed = referents.get(path.resolve(target));
        return observed === undefined ||
          (targets.existingReferentsOnly && Result.isSuccess(observed) && observed.success.absent)
          ? missing(target)
          : Effect.map(Effect.fromResult(observed), (found) => found.path);
      },
      isAbsentReferent: (target) => {
        const resolved = path.resolve(target);
        if (absentReferents.has(resolved)) return true;
        const observed = referents.get(resolved);
        return observed !== undefined && Result.isSuccess(observed) && observed.success.absent;
      },
    } satisfies NativeLocationSet;
  });
