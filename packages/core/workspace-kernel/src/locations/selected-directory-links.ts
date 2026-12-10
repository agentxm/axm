import { selectDirectoryListings, type NativeDirectoryNames } from "./directory-listings.js";
/** Narrow a selected ownership lookup without following the unrelated siblings of an agent link. */
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Path from "effect/Path";
import { ReadableFileVersions } from "./file-versions.js";
import { resolveExistingNativeSpelling, resolveNativeEntry } from "./native-address.js";
const includeAll = () => true;

/**
 * A stable directory version proves its immediate symlink spellings only. The
 * caller still resolves possible owners live. An ordinary package directory in
 * the current physical store cannot be another sibling's source. Copied entries,
 * aliased parents, read failures and non-native ports use the normal resolver.
 */
export const selectNativeLinkCandidates = (
  listings: ReadonlyMap<string, NativeDirectoryNames>,
  sources: ReadonlyArray<string>,
  allSourcesPresent = false,
) =>
  Effect.gen(function* () {
    if (sources.length === 0 || listings.size === 0) return includeAll;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const versions = yield* ReadableFileVersions;
    if (versions?.fileSystem !== fs) return includeAll;
    const selectedDirectories = yield* selectDirectoryListings(listings);
    const selectedSources = new Set(sources);
    const sourceParents = new Set(sources.map((source) => path.dirname(source)));
    const stores = new Set([...sourceParents].map((parent) => path.dirname(parent)));
    const needed = new Set<string>();
    const outside = new Map<string, boolean>();
    for (const [directory, listing] of selectedDirectories) {
      if (listing.links === undefined) continue;
      for (const spelling of listing.links.values()) {
        const immediate = path.resolve(directory, spelling);
        const parent = path.dirname(immediate);
        const store = path.dirname(parent);
        if (sourceParents.has(parent)) continue;
        if (stores.has(store)) needed.add(store);
        else outside.set(immediate, outside.has(immediate));
      }
    }
    const children = new Map<
      string,
      {
        readonly ordinaryDirectories: ReadonlySet<string>;
        readonly folded?: ReadonlySet<string>;
      }
    >();
    for (const store of needed) {
      const entries = yield* fs
        .readDirectoryEntries(store)
        .pipe(Effect.withSpan("axm.projection.inspect-sibling-skill-packages"), Effect.option);
      if (Option.isSome(entries)) {
        const names = entries.value.map(({ name }) => name);
        const simpleNames =
          process.platform !== "win32" && names.every((name) => /^[\x20-\x7e]+$/u.test(name));
        children.set(store, {
          ordinaryDirectories: new Set(
            entries.value.filter(({ type }) => type === "Directory").map(({ name }) => name),
          ),
          ...(simpleNames ? { folded: new Set(names.map((name) => name.toLowerCase())) } : {}),
        });
      }
    }
    // Multiple entries can link to one package in another store. Resolve that
    // source once, including when its parent is missing or redirected.
    const unrelated = new Set<string>();
    for (const [target, repeated] of outside) {
      if (!repeated) continue;
      if (allSourcesPresent) {
        // Missing output cannot be the selected existing source. A direct symlink
        // to another link cannot establish ownership even when its referent matches.
        const found = yield* fs
          .lstat(target)
          .pipe(Effect.withSpan("axm.projection.inspect-competing-skill-source"), Effect.result);
        if (Result.isFailure(found)) {
          if (found.failure.reason._tag === "NotFound") unrelated.add(target);
        } else if (found.success.type === "SymbolicLink") {
          unrelated.add(target);
        } else if (found.success.type === "Directory") {
          const physical = yield* resolveExistingNativeSpelling(target).pipe(Effect.option);
          if (Option.isSome(physical) && !selectedSources.has(physical.value))
            unrelated.add(target);
        }
        continue;
      }
      const entry = yield* resolveNativeEntry(target).pipe(Effect.option);
      if (
        Option.isSome(entry) &&
        (entry.value.kind === "directory" || entry.value.kind === "absent") &&
        !selectedSources.has(entry.value.entryPath)
      ) {
        unrelated.add(target);
      }
    }
    return (directory: string, name: string) => {
      const spelling = selectedDirectories.get(directory)?.links?.get(name);
      if (spelling === undefined) return true;
      const immediate = path.resolve(directory, spelling);
      if (unrelated.has(immediate)) return false;
      const parent = path.dirname(immediate);
      // An indirect symlink can never establish ownership, even if its final referent matches.
      if (selectedDirectories.get(parent)?.links?.has(path.basename(immediate))) return false;
      if (sourceParents.has(parent)) return true;
      const siblings = children.get(path.dirname(parent));
      if (siblings === undefined) return true;
      const nameInStore = path.basename(parent);
      if (siblings.ordinaryDirectories.has(nameInStore)) return false;
      // Exact spelling is needed on case-folding volumes. Unknown, non-ASCII or
      // short-name aliases retain the ordinary per-path ownership check.
      return (
        siblings.folded === undefined ||
        !/^[\x20-\x7e]+$/u.test(nameInStore) ||
        siblings.folded.has(nameInStore.toLowerCase())
      );
    };
  });
