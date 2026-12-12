import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Context from "effect/Context";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import { hasForeignMarkerOnRoute } from "./workspace-markers.js";
import {
  nativeEntryIdentity,
  nativeInode,
  observeNativeReferent,
  type NativeReferentObservation,
} from "./native-inode.js";
import { isLexicallyWithin } from "@agentxm/host-primitives";

export class NativeLocationError extends Data.TaggedError("NativeLocationError")<{
  readonly target: string;
  readonly reason:
    | "unreadable"
    | "dangling-leaf"
    | "dangling-ancestor"
    | "escape"
    | "workspace-conflict"
    | "source-overlap"
    | "hardlink";
  readonly cause?: unknown;
}> {}

// The journal can compare the exact no-follow entry seen by a read-only inventory.
export const nativeEntryInfo = Symbol("no-follow-entry-status");

export interface NativeEntryAddress {
  readonly [nativeEntryInfo]?: FileSystem.File.Info | undefined;
  readonly lexicalPath: string;
  /** Resolve the parent, preserving the leaf entry rather than following its link. */
  readonly entryPath: string;
  /** Undefined for a dangling leaf; missing ordinary leaves retain their future physical path. */
  readonly referentPath: string | undefined;
  readonly kind: "absent" | "symlink" | "file" | "directory" | "other";
  readonly linkTarget: string | undefined;
  readonly device: string | undefined;
  readonly inode: string | undefined;
  readonly links: string | undefined;
}

// A live filesystem observation belongs to this selection. Spreading or comparing
// address values must not copy the observation or include timestamps in equality.
const withEntryInfo = (address: NativeEntryAddress, info: FileSystem.File.Info | undefined) =>
  Object.defineProperty(address, nativeEntryInfo, { value: info });

const notFound = (error: PlatformError.PlatformError): boolean => error.reason._tag === "NotFound";

/** A captured filesystem owns this spelling prefix; resolution must stay inside its read capability. */
export const NativeResolutionRoot = Context.Reference<string | undefined>(
  "@agentxm/workspace-kernel/locations/NativeResolutionRoot",
  { defaultValue: () => undefined },
);

/** A live canonical spelling port; absent on hosts without an authoritative OS answer. */
export const CanonicalNativePath = Context.Reference<
  | (((target: string) => Effect.Effect<string | undefined, NativeLocationError>) & {
      readonly fileSystem?: FileSystem.FileSystem;
      /** An exact existing spelling returned by the host also establishes the spelling of its ancestors. */
      readonly spellsAncestors?: true;
      /** A direct literal and a matching followed native directory identity admit its physical spelling. */
      readonly spellsDirectDirectoryLinks?: true;
    })
  | undefined
>("@agentxm/workspace-kernel/locations/CanonicalNativePath", { defaultValue: () => undefined });

/** A forwarding filesystem may keep the source's native spelling authority only
 * when the source resolver belongs to the filesystem it actually delegates to. */
export const delegateCanonicalNativePath = (
  original: Context.Service.Shape<typeof CanonicalNativePath>,
  source: FileSystem.FileSystem,
  destination: FileSystem.FileSystem,
  read: ((target: string) => Effect.Effect<string | undefined, NativeLocationError>) | undefined,
) =>
  read && original?.fileSystem !== undefined
    ? original.fileSystem === source
      ? Object.assign((target: string) => read(target), {
          fileSystem: destination,
          ...(original.spellsAncestors ? { spellsAncestors: original.spellsAncestors } : {}),
          ...(original.spellsDirectDirectoryLinks
            ? { spellsDirectDirectoryLinks: original.spellsDirectDirectoryLinks }
            : {}),
        })
      : undefined
    : read;

/** The host spelling of a directory or an existing descendant proves its spelling
 * within the finite read selection that observed it. A redirected or constrained source
 * resolves the parent independently. */
export const selectedRootSpelling = (
  canonical: Context.Service.Shape<typeof CanonicalNativePath>,
  fs: FileSystem.FileSystem,
  selected: { readonly directory: string; readonly path: Path.Path } | undefined,
  isActive: () => boolean = () => true,
) => {
  if (!selected || canonical?.fileSystem !== fs || !canonical.spellsAncestors) return canonical;
  const { directory, path } = selected;
  const prefix = directory.endsWith(path.sep) ? directory : directory + path.sep;
  let spelled = false;
  return delegateCanonicalNativePath(canonical, fs, fs, (target) =>
    Effect.gen(function* () {
      if (
        !isActive() ||
        (yield* NativeResolutionRoot) !== undefined ||
        Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem)) !== fs ||
        Option.getOrUndefined(yield* Effect.serviceOption(Path.Path)) !== path
      )
        return yield* canonical(target);
      if (spelled && target === directory) return directory;
      const found = yield* canonical(target);
      if (found === target && (target === directory || target.startsWith(prefix))) spelled = true;
      return found;
    }),
  );
};

/** Only the current admission may reuse the root it just resolved. */
const NativeSpellingRoot = Context.Reference<string | undefined>(
  "@agentxm/workspace-kernel/locations/NativeSpellingRoot",
  { defaultValue: () => undefined },
);

/** The live port's spelling of an existing path; undefined when no authoritative answer applies. */
const portNativeSpelling = (
  target: string,
): Effect.Effect<string | undefined, NativeLocationError> =>
  Effect.gen(function* () {
    const capturedRoot = yield* NativeResolutionRoot;
    const canonical = yield* CanonicalNativePath;
    // Captured views must never call the host, even when the port is installed.
    if (capturedRoot === undefined && canonical !== undefined) return yield* canonical(target);
    return undefined;
  });

/** A native dentry answer already followed the path. Use it directly only for that exact filesystem. */
const nativeReferentLookup = Effect.gen(function* () {
  const canonical = yield* CanonicalNativePath;
  if (
    canonical?.fileSystem === undefined ||
    (yield* NativeResolutionRoot) !== undefined ||
    canonical.fileSystem !== (yield* FileSystem.FileSystem)
  )
    return undefined;
  return (target: string) =>
    canonical(target).pipe(
      Effect.catch((error) => {
        const cause = error.cause;
        return typeof cause === "object" &&
          cause !== null &&
          "code" in cause &&
          cause.code === "ENOENT"
          ? Effect.fail(
              PlatformError.systemError({
                _tag: "NotFound",
                module: "FileSystem",
                method: "realPath",
                pathOrDescriptor: target,
                cause,
              }),
            )
          : Effect.fail<PlatformError.PlatformError | NativeLocationError>(error);
      }),
    );
});

/** realPath can retain caller spelling; only ambiguous lookups need actual directory entries. */
const listedNativeSpelling = (target: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const capturedRoot = yield* NativeResolutionRoot;
    const admissionRoot = yield* NativeSpellingRoot;
    const root =
      capturedRoot ??
      (admissionRoot !== undefined && contains(path, admissionRoot, target)
        ? admissionRoot
        : path.parse(target).root);
    let current = /^[a-z]:\\$/i.test(root) ? root.toUpperCase() : root;
    for (const name of path.relative(root, target).split(path.sep).filter(Boolean)) {
      const entries = yield* fs.readDirectory(current);
      if (entries.includes(name)) {
        current = path.join(current, name);
        continue;
      }
      const supplied = path.join(current, name);
      const info = yield* fs.stat(supplied);
      const inode = nativeInode(info);
      if (Option.isNone(inode))
        return yield* new NativeLocationError({ target, reason: "unreadable" });
      const folded = entries.filter((entry) => entry.toLowerCase() === name.toLowerCase());
      // A short-name alias need not have a textual match. Compare real entries,
      // never lowercase a volume's paths or assume case-insensitive behavior.
      const candidates = folded.length === 1 ? folded : entries;
      const matches = yield* Effect.forEach(candidates, (entry) =>
        Effect.gen(function* () {
          const candidate = path.join(current, entry);
          const observed = yield* fs.stat(candidate);
          const observedInode = nativeInode(observed);
          return Option.isSome(observedInode) &&
            observed.dev === info.dev &&
            observedInode.value === inode.value &&
            observed.mode === info.mode &&
            Option.getOrUndefined(observed.birthtime)?.getTime() ===
              Option.getOrUndefined(info.birthtime)?.getTime()
            ? Option.some(entry)
            : Option.none<string>();
        }),
      );
      const names = matches.flatMap((entry) => (Option.isSome(entry) ? [entry.value] : []));
      const actual = names[0];
      if (names.length !== 1 || actual === undefined)
        return yield* new NativeLocationError({ target, reason: "unreadable" });
      current = path.join(current, actual);
    }
    return current;
  }).pipe(
    Effect.mapError((cause) =>
      cause instanceof NativeLocationError
        ? cause
        : new NativeLocationError({ target, reason: "unreadable", cause }),
    ),
  );

const existingNativeSpelling = (target: string) =>
  Effect.gen(function* () {
    const spelling = yield* portNativeSpelling(target);
    return spelling ?? (yield* listedNativeSpelling(target));
  });

interface SelectedNativeRoots {
  readonly candidates: ReadonlySet<string>;
  readonly observations: Map<string, ObservedNativeEntry>;
}

/** Follow the nearest existing physical ancestor and spell it with the given step. */
const resolveReferentWith = (
  target: string,
  spellExisting: (
    resolved: string,
  ) => Effect.Effect<string, NativeLocationError, FileSystem.FileSystem | Path.Path>,
  roots?: SelectedNativeRoots,
): Effect.Effect<
  { readonly path: string; readonly absent: boolean },
  NativeLocationError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    let current = path.resolve(target);
    const suffix: Array<string> = [];
    let absent = false;
    const direct =
      spellExisting === existingNativeSpelling ? yield* nativeReferentLookup : undefined;
    while (true) {
      // If this missing path reaches a root the same assertion must inspect,
      // collect its no-follow identity before the required canonical lookup.
      const rootInfo =
        direct !== undefined && roots?.candidates.has(current)
          ? yield* fs.lstat(current).pipe(Effect.option)
          : undefined;
      const lookup =
        direct === undefined
          ? fs.realPath(current).pipe(Effect.flatMap(spellExisting))
          : direct(current).pipe(
              Effect.flatMap((real) =>
                real === undefined
                  ? fs.realPath(current).pipe(Effect.flatMap(listedNativeSpelling))
                  : Effect.succeed(real),
              ),
            );
      const resolved = yield* lookup.pipe(Effect.result);
      if (resolved._tag === "Success") {
        if (
          rootInfo &&
          Option.isSome(rootInfo) &&
          rootInfo.value.type === "Directory" &&
          resolved.success === current
        )
          roots?.observations.set(current, ordinaryEntry(current, rootInfo.value));
        return { path: path.join(resolved.success, ...suffix.reverse()), absent };
      }
      if (resolved.failure instanceof NativeLocationError) return yield* resolved.failure;
      if (!notFound(resolved.failure)) {
        return yield* new NativeLocationError({
          target,
          reason: "unreadable",
          cause: resolved.failure,
        });
      }
      // exists() follows the leaf and mistakes a dangling link for absence.
      const link = yield* fs.readLink(current).pipe(Effect.result);
      if (link._tag === "Success") {
        return yield* new NativeLocationError({
          target,
          reason: suffix.length === 0 ? "dangling-leaf" : "dangling-ancestor",
        });
      }
      // A failed referent lookup alone might describe a dangling link. Only a
      // missing entry on both native lookups proves this route absent.
      if (notFound(link.failure)) absent = true;
      const parent = path.dirname(current);
      if (parent === current) {
        return yield* new NativeLocationError({
          target,
          reason: "unreadable",
          cause: resolved.failure,
        });
      }
      suffix.push(path.basename(current));
      current = parent;
    }
  });

/**
 * Resolve a physical referent with an explicit absent flag. Unreadable ancestors fail with
 * NativeLocationError.
 */
export const resolveNativeReferentStatus = (target: string) =>
  resolveReferentWith(target, existingNativeSpelling);

/** Resolve missing suffixes through the nearest existing physical ancestor. */
export const resolveNativeReferent = (
  target: string,
): Effect.Effect<string, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
  Effect.map(resolveNativeReferentStatus(target), (found) => found.path);

/**
 * Resolve an existing path strictly: a missing path or dangling link fails
 * with its realPath failure. When the live port spells the followed path, that
 * answer is final; otherwise resolution re-follows the path before walking its
 * directory listings, so the port is consulted at most once.
 */
export const resolveExistingNativeSpelling = (
  target: string,
): Effect.Effect<
  string,
  PlatformError.PlatformError | NativeLocationError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const direct = yield* nativeReferentLookup;
    if (direct !== undefined) {
      const resolved = yield* direct(target);
      if (resolved !== undefined) return resolved;
      return yield* fs.realPath(target).pipe(Effect.flatMap(listedNativeSpelling));
    }
    const real = yield* fs.realPath(target);
    const spelling = yield* portNativeSpelling(real);
    if (spelling !== undefined) return spelling;
    return (yield* resolveReferentWith(real, listedNativeSpelling)).path;
  });

/**
 * An entry's address with the followed stat its resolution made, none when that
 * stat found nothing. Valid only within the check that resolved it.
 */
export interface ObservedNativeEntry {
  readonly address: NativeEntryAddress;
  readonly referent: Option.Option<NativeReferentObservation>;
}

/** Compare an entry selected for a proposed mutation with the holder's independent observation. */
export const sameObservedNativeEntry = (
  selected: Pick<ObservedNativeEntry, "address">,
  current: ObservedNativeEntry,
): boolean => {
  if (selected.address.kind === "absent")
    return (
      current.address.kind === "absent" && selected.address.entryPath === current.address.entryPath
    );
  const first = selected.address[nativeEntryInfo],
    held = current.address[nativeEntryInfo];
  const identity = first && Option.getOrUndefined(nativeEntryIdentity(first));
  return (
    identity !== undefined &&
    held !== undefined &&
    Option.contains(nativeEntryIdentity(held), identity) &&
    selected.address.kind === current.address.kind &&
    selected.address.entryPath === current.address.entryPath &&
    selected.address.linkTarget === current.address.linkTarget
  );
};

/**
 * Resolve the physical entry address, including an absent target. Unreadable paths fail with
 * NativeLocationError.
 */
export const resolveNativeEntry = (
  target: string,
): Effect.Effect<NativeEntryAddress, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
  Effect.map(resolveObservedNativeEntry(target), ({ address }) => address);

/** `resolveNativeEntry`, keeping the followed stat that produced the address. */
const ordinaryEntry = (spelling: string, info: FileSystem.File.Info): ObservedNativeEntry => ({
  address: withEntryInfo(
    {
      lexicalPath: spelling,
      entryPath: spelling,
      referentPath: spelling,
      kind: info.type === "File" ? "file" : info.type === "Directory" ? "directory" : "other",
      linkTarget: undefined,
      device: info.dev.toString(),
      inode: Option.getOrUndefined(nativeInode(info)),
      links: Option.getOrUndefined(Option.map(info.nlink, String)),
    },
    info,
  ),
  referent: Option.some(observeNativeReferent(info)),
});

const entryStatus = (read: FileSystem.FileSystem["stat"], file: string, target: string) =>
  read(file).pipe(
    Effect.map(Option.some),
    Effect.catchIf(notFound, () => Effect.succeedNone),
    Effect.mapError((cause) => new NativeLocationError({ target, reason: "unreadable", cause })),
  );

const observeEntry = (
  target: string,
  roots?: SelectedNativeRoots,
  knownDirectories?: ReadonlySet<string>,
  lexicalStatus?: Option.Option<FileSystem.File.Info>,
): Effect.Effect<ObservedNativeEntry, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const lexicalPath = path.resolve(target);
    const lexical = lexicalStatus ?? (yield* entryStatus(fs.lstat, lexicalPath, target));
    if (Option.isSome(lexical) && lexical.value.type !== "SymbolicLink") {
      const info = lexical.value;
      // An existing ordinary leaf has one entry/referent path. Resolve it live
      // once rather than independently normalizing its parent and then the leaf.
      const referentPath = yield* resolveNativeReferent(lexicalPath);
      // Aliases must still admit reads through their physical spelling.
      if (referentPath === lexicalPath) {
        return ordinaryEntry(lexicalPath, info);
      }
    }
    const parentPath = path.dirname(lexicalPath);
    const parent = yield* (
      Option.isNone(lexical) && roots
        ? resolveReferentWith(parentPath, existingNativeSpelling, roots).pipe(
            Effect.map((found) => found.path),
          )
        : resolveNativeReferent(parentPath)
    ).pipe(
      // The parent's own dangling leaf is this entry's dangling ancestor.
      Effect.mapError((cause) =>
        cause.reason === "dangling-leaf"
          ? new NativeLocationError({ target, reason: "dangling-ancestor", cause })
          : cause,
      ),
    );
    const entryPath = path.join(parent, path.basename(lexicalPath));
    // A differently spelled physical parent is an independent constrained lookup.
    const entry =
      entryPath === lexicalPath ? lexical : yield* entryStatus(fs.lstat, entryPath, target);
    const link =
      Option.isSome(entry) && entry.value.type === "SymbolicLink"
        ? Option.some(
            yield* fs
              .readLink(entryPath)
              .pipe(
                Effect.mapError(
                  (cause) => new NativeLocationError({ target, reason: "unreadable", cause }),
                ),
              ),
          )
        : Option.none<string>();
    let canonicalEntry = entryPath;
    if (Option.isSome(link)) {
      const entries = yield* fs
        .readDirectory(parent)
        .pipe(
          Effect.mapError(
            (cause) => new NativeLocationError({ target, reason: "unreadable", cause }),
          ),
        );
      const basename = path.basename(lexicalPath);
      if (!entries.includes(basename)) {
        // readLink already proved the supplied spelling exists. Consult the
        // directory's actual names instead of assuming every volume folds case.
        const matches = entries.filter((name) => name.toLowerCase() === basename.toLowerCase());
        const actual = matches[0];
        if (matches.length !== 1 || actual === undefined)
          return yield* new NativeLocationError({ target, reason: "unreadable" });
        canonicalEntry = path.join(parent, actual);
      }
    }
    const info = Option.isSome(link) ? yield* entryStatus(fs.stat, entryPath, target) : entry;
    // A live stat through the link still tests this exact route and its current
    // referent. An independently inspected ordinary directory can supply its
    // physical spelling only for that same object and a direct literal.
    if (
      knownDirectories?.size &&
      Option.isSome(link) &&
      Option.isSome(info) &&
      info.value.type === "Directory"
    ) {
      const native = yield* CanonicalNativePath;
      const immediate = path.resolve(parent, link.value);
      if (
        native?.fileSystem === fs &&
        native.spellsDirectDirectoryLinks &&
        (yield* NativeResolutionRoot) === undefined &&
        knownDirectories.has(immediate) &&
        (link.value === immediate || link.value === path.relative(parent, immediate))
      ) {
        const directory = yield* observeEntry(immediate).pipe(Effect.option);
        const inode = nativeInode(info.value);
        if (
          Option.isSome(directory) &&
          Option.isSome(inode) &&
          directory.value.address.kind === "directory" &&
          directory.value.address.entryPath === immediate &&
          directory.value.address.device === info.value.dev.toString() &&
          directory.value.address.inode === inode.value
        ) {
          return {
            address: withEntryInfo(
              {
                ...directory.value.address,
                lexicalPath,
                entryPath: canonicalEntry,
                kind: "symlink",
                linkTarget: link.value,
                links: Option.getOrUndefined(Option.map(info.value.nlink, String)),
              },
              Option.getOrUndefined(entry),
            ),
            referent: Option.some(observeNativeReferent(info.value)),
          };
        }
      }
    }
    const referentPath = Option.isSome(info)
      ? yield* resolveNativeReferent(entryPath)
      : Option.isSome(link)
        ? undefined
        : entryPath;
    const inode = Option.isSome(info) ? nativeInode(info.value) : Option.none<string>();
    return {
      address: withEntryInfo(
        {
          lexicalPath,
          // Referent resolution supplies observed spelling for existing non-links, including case aliases.
          entryPath:
            Option.isNone(link) && referentPath !== undefined ? referentPath : canonicalEntry,
          referentPath,
          kind: Option.isSome(link)
            ? "symlink"
            : Option.isNone(info)
              ? "absent"
              : info.value.type === "File"
                ? "file"
                : info.value.type === "Directory"
                  ? "directory"
                  : "other",
          linkTarget: Option.getOrUndefined(link),
          device: Option.isSome(info) ? info.value.dev.toString() : undefined,
          inode: Option.getOrUndefined(inode),
          links: Option.isSome(info)
            ? Option.getOrUndefined(Option.map(info.value.nlink, String))
            : undefined,
        },
        Option.getOrUndefined(entry),
      ),
      referent: Option.map(info, observeNativeReferent),
    };
  });

/** Preserve the full followed address using an independently inspected ordinary
 * directory only for a freshly selected literal that points directly to it. */
export const resolveNativeEntryForDirectories = (
  target: string,
  directories: ReadonlySet<string>,
) => Effect.map(observeEntry(target, undefined, directories), ({ address }) => address);

/** A reader that needs only the entry kind does not require the physical spelling of an
 * existing file. A missing entry can still have a redirected or dangling ancestor. */
export const readNativeEntryKind = (
  target: string,
): Effect.Effect<
  NativeEntryAddress["kind"],
  NativeLocationError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.resolve(target);
    const status = yield* entryStatus(fs.lstat, file, target);
    if (Option.isSome(status) && (yield* NativeResolutionRoot) === undefined) {
      switch (status.value.type) {
        case "File":
          return "file";
        case "Directory":
          return "directory";
        case "SymbolicLink":
          return "symlink";
        default:
          return "other";
      }
    }
    return (yield* observeEntry(file, undefined, undefined, status)).address.kind;
  });

// Admission roots are capability prefixes, not arbitrary live aliases.
/**
 * Observe a native entry with its address and available metadata. Propagate resolution failures.
 */
export const resolveObservedNativeEntry = (target: string) => observeEntry(target);

/** One selected target and any bounded ordinary root its missing suffix actually visited. */
export const resolveNativeTargetAndRoots = (target: string, roots: readonly string[]) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const observations = new Map<string, ObservedNativeEntry>();
    const candidates = new Set(roots.map((root) => path.resolve(root)));
    const observedTarget = yield* observeEntry(target, { candidates, observations });
    if (
      observedTarget.address.kind !== "absent" ||
      observedTarget.address.lexicalPath !== observedTarget.address.entryPath
    )
      observations.clear();
    return { observedTarget, observations };
  });

const contains = (path: Path.Path, parent: string, child: string): boolean =>
  isLexicallyWithin(path, parent, child, { windowsPrefix: true });

/**
 * Test lexical containment in either direction. Resolve physical aliases before using this for a
 * physical overlap check.
 */
export const pathsOverlap = (path: Path.Path, left: string, right: string): boolean =>
  contains(path, left, right) || contains(path, right, left);

/** Judge two addresses resolved by the same check; `target` names the refused output. */
const judgePhysicalOverlap = (
  path: Path.Path,
  target: string,
  sourceAddress: NativeEntryAddress,
  targetAddress: NativeEntryAddress,
): Effect.Effect<void, NativeLocationError> =>
  Effect.gen(function* () {
    const sourcePath = sourceAddress.referentPath ?? sourceAddress.entryPath;
    const targetPath = targetAddress.referentPath ?? targetAddress.entryPath;
    const sameInode =
      sourceAddress.inode !== undefined &&
      sourceAddress.inode === targetAddress.inode &&
      sourceAddress.device === targetAddress.device;
    if (
      sourceAddress.kind === "file" &&
      targetAddress.kind === "file" &&
      (sourceAddress.inode === undefined || targetAddress.inode === undefined)
    )
      return yield* new NativeLocationError({
        target,
        reason: "unreadable",
        cause: "source-or-target-identity-unavailable",
      });
    if (
      sameInode ||
      pathsOverlap(path, sourcePath, targetPath) ||
      pathsOverlap(path, sourcePath, targetAddress.entryPath)
    ) {
      return yield* new NativeLocationError({ target, reason: "source-overlap" });
    }
  });

/**
 * The overlap judgment of `assertNoPhysicalOverlap` over addresses the caller
 * resolved within the same check, before any write; `target` names the refused
 * output in the error.
 */
export const assertResolvedNoPhysicalOverlap = (
  target: string,
  sourceAddress: NativeEntryAddress,
  targetAddress: NativeEntryAddress,
): Effect.Effect<void, NativeLocationError, Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    return yield* judgePhysicalOverlap(path, target, sourceAddress, targetAddress);
  });

/** Source and output trees must not coincide, nest, or address the same hardlinked file. */
export const assertNoPhysicalOverlap = (
  source: string,
  target: string,
): Effect.Effect<void, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const sourceAddress = yield* resolveNativeEntry(source);
    const targetAddress = yield* resolveNativeEntry(target);
    return yield* judgePhysicalOverlap(path, target, sourceAddress, targetAddress);
  });

/**
 * The overlap check of several sources against one output within a single
 * check. Each call resolves its source first, as `assertNoPhysicalOverlap`
 * does. An immediately admitted output supplies its physical spelling; otherwise
 * the first call resolves the output for the lifetime of this checker.
 */
export const noPhysicalOverlapWith = (target: string, selected?: NativeEntryAddress) =>
  Effect.map(
    selected?.lexicalPath === target
      ? Effect.succeed(Effect.succeed(selected))
      : Effect.cached(resolveNativeEntry(target)),
    (targetAddress) =>
      (
        source: string,
      ): Effect.Effect<void, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
        Effect.gen(function* () {
          const path = yield* Path.Path;
          const sourceAddress = yield* resolveNativeEntry(source);
          return yield* judgePhysicalOverlap(path, target, sourceAddress, yield* targetAddress);
        }),
  );

/**
 * Authorize the physical boundary beneath one workspace root. A nested workspace
 * is an independent writer; sharing its boundaries is refused. Content mutation
 * follows the leaf explicitly, while entry mutation preserves the leaf itself.
 */
export const assertNativeMutationWithin = (
  root: string,
  target: string,
  mutation: "entry" | "content" = "entry",
  ownerRoot: string = root,
): Effect.Effect<NativeEntryAddress, NativeLocationError, FileSystem.FileSystem | Path.Path> =>
  Effect.map(
    admitNativeMutationWithin(root, target, mutation, ownerRoot),
    ({ address }) => address,
  );

const exactNativeAncestor = (path: Path.Path, ancestor: string, target: string) =>
  target === ancestor ||
  target.startsWith(ancestor.endsWith(path.sep) ? ancestor : ancestor + path.sep);

/** Only the canonical spelling just observed for this entry can establish an ancestor. */
const physicalMutationRoots = (
  path: Path.Path,
  root: string,
  owner: string,
  target: string,
  exact: boolean,
  self?: string,
) =>
  Effect.gen(function* () {
    const enclosed = (ancestor: string) =>
      exact && target !== ancestor && exactNativeAncestor(path, ancestor, target);
    const physicalRoot = self ?? (enclosed(root) ? root : yield* resolveNativeReferent(root));
    const physicalOwnerRoot =
      owner === root ? physicalRoot : enclosed(owner) ? owner : yield* resolveNativeReferent(owner);
    return { physicalRoot, physicalOwnerRoot };
  });

/**
 * `assertNativeMutationWithin`, returning the fresh resolutions it admitted:
 * the physical roots, the entry's address and the followed stat behind it.
 */
export const admitNativeMutationWithin = (
  root: string,
  target: string,
  mutation: "entry" | "content" = "entry",
  ownerRoot: string = root,
  observeDirectory?: (directory: string, referent: NativeReferentObservation) => void,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const lexicalRoot = path.resolve(root);
    const lexicalOwner = path.resolve(ownerRoot);
    const lexicalTarget = path.resolve(target);
    // A native entry's canonical parent already establishes every exact
    // ancestor spelling. For a missing suffix this is the same nearest-existing
    // ancestor used by root resolution. A link still has its own followed referent.
    const native =
      exactNativeAncestor(path, lexicalRoot, lexicalTarget) &&
      (yield* NativeSpellingRoot) === undefined &&
      (yield* nativeReferentLookup) !== undefined;
    const selected = native
      ? yield* resolveObservedNativeEntry(target).pipe(Effect.result)
      : undefined;
    const observed = selected?._tag === "Success" ? selected.success : undefined;
    const parentSpelling = observed?.address.entryPath === lexicalTarget;
    const self = lexicalRoot === lexicalTarget ? observed?.address.referentPath : undefined;
    const enclosed = lexicalRoot !== lexicalTarget && parentSpelling;
    const { physicalRoot, physicalOwnerRoot } = yield* physicalMutationRoots(
      path,
      lexicalRoot,
      lexicalOwner,
      lexicalTarget,
      parentSpelling,
      self,
    );
    const entry =
      observed && (self !== undefined || enclosed)
        ? observed
        : yield* resolveObservedNativeEntryWithin(target, physicalRoot);
    yield* assertResolvedNativeMutationWithin({
      physicalRoot,
      physicalOwnerRoot,
      target,
      mutation,
      address: entry.address,
      ...(observeDirectory ? { observeDirectory } : {}),
    });
    return { physicalRoot, physicalOwnerRoot, ...entry };
  });

/** A prospective ordinary name belongs to its live physical parent. Exclusive mkdir
 * arbitrates the leaf and refuses to replace an existing file, link or directory. */
export const admitExclusiveDirectoryName = (
  root: string,
  target: string,
  ownerRoot: string,
  observeDirectory?: (directory: string, referent: NativeReferentObservation) => void,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const lexical = path.resolve(target);
    const parent = path.dirname(lexical);
    const physicalParent = yield* resolveNativeReferent(parent);
    const boundary = path.join(physicalParent, path.basename(lexical));
    const exact =
      parent === physicalParent &&
      (yield* NativeSpellingRoot) === undefined &&
      (yield* nativeReferentLookup) !== undefined;
    const roots = yield* physicalMutationRoots(
      path,
      path.resolve(root),
      path.resolve(ownerRoot),
      lexical,
      exact,
    );
    yield* assertPhysicalBoundary({ ...roots, target, boundary, observeDirectory });
    return roots;
  });

const assertPhysicalBoundary = (
  args: {
    readonly physicalRoot: string;
    readonly physicalOwnerRoot: string;
    readonly target: string;
    readonly boundary: string;
    readonly directory?: string;
    readonly observeDirectory?:
      ((directory: string, referent: NativeReferentObservation) => void) | undefined;
  },
  content?: NativeEntryAddress,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    if (!contains(path, args.physicalRoot, args.boundary))
      return yield* new NativeLocationError({ target: args.target, reason: "escape" });
    if (content && content.kind !== "directory" && BigInt(content.links ?? "1") > 1n)
      return yield* new NativeLocationError({ target: args.target, reason: "hardlink" });
    const foreign = yield* hasForeignMarkerOnRoute(
      args.physicalRoot,
      args.directory ?? path.dirname(args.boundary),
      args.physicalOwnerRoot,
      args.observeDirectory,
    ).pipe(
      Effect.mapError(
        (cause) => new NativeLocationError({ target: args.target, reason: "unreadable", cause }),
      ),
    );
    if (foreign)
      return yield* new NativeLocationError({ target: args.target, reason: "workspace-conflict" });
  });

/** Internal to one admission: callers supply only its fresh resolutions, never retained witnesses. */
export const assertResolvedNativeMutationWithin = (args: {
  readonly physicalRoot: string;
  readonly physicalOwnerRoot: string;
  readonly target: string;
  readonly mutation: "entry" | "content" | "children";
  readonly address: NativeEntryAddress;
  readonly observeDirectory?: (directory: string, referent: NativeReferentObservation) => void;
}) =>
  Effect.gen(function* () {
    const { target, mutation, address } = args;
    const boundary = mutation === "entry" ? address.entryPath : address.referentPath;
    if (boundary === undefined)
      return yield* new NativeLocationError({ target, reason: "dangling-leaf" });
    yield* assertPhysicalBoundary(
      { ...args, boundary, ...(mutation === "children" ? { directory: boundary } : {}) },
      mutation === "content" ? address : undefined,
    );
    return address;
  });

/** Reuse only the physical spelling prefix freshly observed by this admission. */
export const resolveNativeEntryWithin = (target: string, physicalRoot: string) =>
  resolveNativeEntry(target).pipe(Effect.provideService(NativeSpellingRoot, physicalRoot));

/** `resolveNativeEntryWithin`, keeping the followed stat that produced the address. */
export const resolveObservedNativeEntryWithin = (target: string, physicalRoot: string) =>
  resolveObservedNativeEntry(target).pipe(Effect.provideService(NativeSpellingRoot, physicalRoot));
