import * as Option from "effect/Option";
import * as Result from "effect/Result";
/** Confirm native directory names across closure boundaries, without granting write authority. */
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as SynchronizedRef from "effect/SynchronizedRef";
import { ReadableFileVersions } from "./file-versions.js";

type Witness = NonNullable<Context.Service.Shape<typeof ReadableFileVersions>>;
type DirectoryVersion = NonNullable<Witness["directoryVersion"]>;
export type BeforeDirectoryListing = (
  directory: string,
  witness: DirectoryVersion,
) => Effect.Effect<string | undefined> | undefined;
/** Search permission already observed by the current physical read phase. The
 * same proof can serve any reader of its original filesystem and path semantics. */
export const CurrentDirectoryFacts = Context.Reference<
  | {
      readonly fileSystem: FileSystem.FileSystem;
      readonly path: Path.Path;
      readonly searched: (directory: string) => Effect.Effect<boolean>;
      readonly native?: {
        readonly source: FileSystem.FileSystem;
        readonly beforeListing: BeforeDirectoryListing;
      };
    }
  | undefined
>("@agentxm/workspace-kernel/locations/CurrentDirectoryFacts", { defaultValue: () => undefined });

const directorySource = Symbol("native directory source");

export interface NativeDirectoryNames {
  readonly names: ReadonlyArray<string>;
  readonly [directorySource]?: {
    readonly fileSystem: FileSystem.FileSystem;
    readonly path: Path.Path;
    readonly directory: string;
    readonly execution: object | undefined;
  };
  /** The immediate spellings help select candidates. Resolving a selected entry still reads its current link. */
  readonly links?: ReadonlyMap<string, string>;
}
/** A directory version covers immediate names only if it stayed readable throughout the listing. */
export const observeDirectoryListing = <A, E, R>(
  directory: string,
  version: DirectoryVersion | undefined,
  list: Effect.Effect<A, E, R>,
  before: Effect.Effect<string | undefined>,
) =>
  Effect.gen(function* () {
    const initial = yield* before;
    const value = yield* list;
    const final =
      initial === undefined || !version
        ? undefined
        : yield* version(directory).pipe(Effect.withSpan("axm.directory.version-after-list"));
    return { value, stamp: initial === final ? final : undefined };
  });

type Listing =
  | { readonly state: "first" | "seen" | "unsupported" }
  | { readonly state: "confirmed"; readonly stamp: string; readonly entries: NativeDirectoryNames };

type DirectorySlots = Map<Witness, Map<string, SynchronizedRef.SynchronizedRef<Listing>>>;
const CurrentDirectoryReads = Context.Reference<
  { readonly workspace: object; readonly slots: () => DirectorySlots | undefined } | undefined
>("@agentxm/workspace-kernel/locations/CurrentDirectoryReads", { defaultValue: () => undefined });

/** A finite inventory can consume immediate names and link spellings from its own source.
 * Each new selection checks the read execution once before examining individual entries. */
export const selectDirectoryListings = (listings: ReadonlyMap<string, NativeDirectoryNames>) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const execution = yield* CurrentDirectoryReads;
    const selected = new Map<string, NativeDirectoryNames>();
    if (execution !== undefined && execution.slots() === undefined) return selected;
    for (const [directory, listing] of listings) {
      const source = listing[directorySource];
      if (
        source?.fileSystem === fileSystem &&
        source.path === path &&
        source.directory === directory &&
        source.execution === execution
      )
        selected.set(directory, listing);
    }
    return selected;
  });

/** The executor bounds re-confirmable names across its live work and independent readbacks.
 * Holding a transaction or a file claim cannot open or prolong this reader. */
export const withWorkspaceDirectoryReads = <A, E, R>(
  workspace: object,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const current = yield* CurrentDirectoryReads;
    if (current?.workspace === workspace && current.slots() !== undefined) return yield* body;
    let slots: DirectorySlots | undefined = new Map();
    return yield* body.pipe(
      Effect.provideService(CurrentDirectoryReads, { workspace, slots: () => slots }),
      Effect.ensuring(
        Effect.sync(() => {
          slots = undefined;
        }),
      ),
    );
  });

/** Names can confirm later membership. A first link census serves its immediate selection,
 * and a repeated census can confirm the more expensive link spellings. */
export const captureNativeDirectoryNames = (
  directory: string,
  options: {
    readonly requireSearch?: boolean;
    readonly includeLinks?: boolean;
  } = {},
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    // Reading names alone can succeed without permission to search the directory for a child.
    const observed = yield* CurrentDirectoryFacts;
    const search = options.requireSearch
      ? Effect.gen(function* () {
          if (
            observed?.fileSystem === fs &&
            observed.path === path &&
            (yield* observed.searched(directory))
          )
            return;
          yield* fs.stat(`${directory}${path.sep}.`);
        })
      : Effect.void;
    const target = path.resolve(directory);
    // A lexical parent can name a different physical directory after symlink traversal.
    // Only an absolute, unmodified spelling can supply evidence for another reader.
    if (target !== directory)
      return {
        names: yield* fs.readDirectory(directory).pipe(Effect.tap(() => search)),
      };
    const lifetime = yield* CurrentDirectoryReads;
    const source = { fileSystem: fs, path, directory, execution: lifetime };
    const listings = lifetime?.slots();
    const witness = yield* ReadableFileVersions;
    const read: Effect.Effect<
      NativeDirectoryNames,
      Effect.Error<ReturnType<typeof fs.readDirectory>>
    > = Effect.gen(function* () {
      if (!options.includeLinks || witness?.fileSystem !== fs)
        return { names: yield* fs.readDirectory(directory), [directorySource]: source };
      const entries = yield* fs.readDirectoryEntries(directory);
      const names = entries.map(({ name }) => name);
      if (names.length <= 1) return { names, [directorySource]: source };
      const links = new Map<string, string>();
      for (const { name, type } of entries) {
        if (type !== "SymbolicLink") continue;
        const spelling = yield* fs.readLink(path.join(target, name)).pipe(Effect.option);
        if (Option.isSome(spelling)) links.set(name, spelling.value);
      }
      return { names, links, [directorySource]: source };
    });
    const checkedRead = read.pipe(Effect.tap(() => search));
    if (
      listings === undefined ||
      witness?.fileSystem !== fs ||
      witness.directoryVersion === undefined
    )
      return yield* checkedRead;
    const version = witness.directoryVersion;
    let entries = listings.get(witness);
    if (entries === undefined) {
      entries = new Map();
      listings.set(witness, entries);
    }
    let slot = entries.get(target);
    if (slot === undefined) {
      slot = SynchronizedRef.makeUnsafe<Listing>({ state: "first" });
      entries.set(target, slot);
    }
    return yield* SynchronizedRef.modifyEffect(
      slot,
      (
        prior,
      ): Effect.Effect<
        readonly [NativeDirectoryNames, Listing],
        Effect.Error<ReturnType<typeof fs.readDirectory>>
      > =>
        Effect.gen(function* () {
          if ((prior.state === "first" && options.includeLinks) || prior.state === "unsupported")
            return [
              yield* options.includeLinks && prior.state === "first"
                ? checkedRead.pipe(Effect.withSpan("axm.directory.first-link-census"))
                : checkedRead,
              { state: prior.state === "first" ? "seen" : "unsupported" },
            ] as const;
          const earlier =
            observed?.native?.source === fs && observed.path === path
              ? observed.native.beforeListing(target, version)
              : undefined;
          const before = yield* (earlier ?? version(target)).pipe(
            Effect.withSpan("axm.directory.version-before-list"),
          );
          if (
            prior.state === "confirmed" &&
            before === prior.stamp &&
            prior.entries[directorySource]?.path === path &&
            (!options.includeLinks ||
              prior.entries.names.length <= 1 ||
              prior.entries.links !== undefined)
          )
            return [prior.entries, prior] as const;
          const { value: listing, stamp } = yield* observeDirectoryListing(
            target,
            version,
            options.includeLinks && before !== undefined
              ? read.pipe(Effect.withSpan("axm.directory.capture-link-census"))
              : read,
            Effect.succeed(before),
          );
          if (stamp === undefined) yield* search;
          if (before === undefined) return [listing, { state: "unsupported" }] as const;
          const entries: NativeDirectoryNames = {
            names: Object.freeze([...listing.names]),
            [directorySource]: source,
            ...(stamp !== undefined && listing.links !== undefined ? { links: listing.links } : {}),
          };
          return [
            entries,
            stamp !== undefined ? { state: "confirmed", stamp, entries } : { state: "seen" },
          ] as const;
        }),
    );
  });

export const readNativeDirectoryNames = (directory: string, requireSearch = false) =>
  captureNativeDirectoryNames(directory, { requireSearch }).pipe(Effect.map(({ names }) => names));

const asciiName = (name: string): boolean => {
  for (const character of name) if (character.charCodeAt(0) > 127) return false;
  return true;
};

/** One successfully searched root rules out missing local ancestors for an entire family.
 * An overridden external path, unknown spelling, unreadable root or ambiguous Unicode falls back to its own reader. */
export const observeNativeContainerMembership = (root: string, paths: readonly string[]) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const candidates = new Map<string, string>();
    for (const target of paths) {
      const relative = path.relative(root, target);
      const first = relative.split(path.sep)[0];
      if (
        first &&
        first !== ".." &&
        !/[~. ]$/u.test(first) &&
        !first.includes("~") &&
        !(path.sep === "\\" && /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(first)) &&
        !path.isAbsolute(relative) &&
        asciiName(first)
      )
        candidates.set(target, first.toLowerCase());
    }
    const absent = new Set<string>();
    if (new Set(candidates.values()).size <= 1) return { absent, names: undefined };
    // This one listing serves multiple independent optional native routes. A later co-reader
    // can confirm the same namespace without listing it again, even across an admission.
    const listed = yield* captureNativeDirectoryNames(root, {
      requireSearch: true,
    }).pipe(
      Effect.map(({ names }) => names),
      Effect.result,
    );
    if (Result.isFailure(listed)) return { absent, names: undefined };
    if (listed.success.every(asciiName)) {
      const names = new Set(listed.success.map((name) => name.toLowerCase()));
      for (const [target, first] of candidates) if (!names.has(first)) absent.add(target);
    }
    return { absent, names: listed.success };
  });
