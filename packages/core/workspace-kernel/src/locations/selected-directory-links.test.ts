import { expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { captureNativeDirectoryNames } from "./directory-listings.js";
import { ReadableFileVersions } from "./file-versions.js";
import { ReadableFileVersionsLive } from "./live.js";
import { resolveObservedNativeEntry, sameObservedNativeEntry } from "./native-address.js";
import { selectNativeLinkCandidates } from "./selected-directory-links.js";
import { captureNativeLocationSet } from "./native-location-set.js";
import { withWorkspaceDirectoryReads } from "./directory-listings.js";

it.effect("finds a newly owned Skill link after another writer replaces it at the same name", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem,
      path = yield* Path.Path;
    const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
    const native = path.join(root, "native"),
      store = path.join(root, "store");
    const first = path.join(store, "first", "src"),
      next = path.join(store, "next", "src"),
      alias = path.join(native, "legacy");
    yield* fs.makeDirectory(native);
    yield* fs.makeDirectory(first, { recursive: true });
    yield* fs.makeDirectory(next, { recursive: true });
    yield* fs.symlink(first, path.join(native, "other"));
    yield* fs.symlink(first, alias);
    const owned = Effect.gen(function* () {
      const listing = yield* captureNativeDirectoryNames(native, { includeLinks: true });
      const include = yield* selectNativeLinkCandidates(new Map([[native, listing]]), [next]);
      return include(native, "legacy");
    });
    yield* withWorkspaceDirectoryReads(
      {},
      Effect.gen(function* () {
        expect(yield* owned).toBe(false);
        expect(yield* owned).toBe(false);
        yield* fs.remove(alias);
        yield* fs.symlink(next, alias);
        expect(yield* owned).toBe(true);
        expect(yield* fs.readLink(alias)).toBe(next);
      }),
    );
  }).pipe(
    Effect.scoped,
    Effect.provide(ReadableFileVersionsLive.pipe(Layer.provideMerge(NodeServices.layer))),
  ),
);

it.effect(
  "selected Skill links share sibling spelling, recheck source parents and discover redirected and legacy owners",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const native = path.join(root, "native");
      const store = path.join(root, "store");
      const first = path.join(store, "one", "src");
      const second = path.join(store, "two", "src");
      const legacy = path.join(native, "old-name");
      const sibling = path.join(native, "other");
      const chain = path.join(native, "indirect");
      const copied = path.join(native, "copied");
      yield* fs.makeDirectory(first, { recursive: true });
      yield* fs.makeDirectory(second, { recursive: true });
      yield* fs.makeDirectory(native);
      yield* fs.makeDirectory(copied);
      yield* fs.symlink(first, legacy);
      yield* fs.symlink(second, sibling);
      yield* fs.symlink(legacy, chain);
      const calls = new Map<string, number>();
      const enumerated: string[] = [];
      const actual = FileSystem.make({
        ...fs,
        readDirectoryEntries: (directory) =>
          fs
            .readDirectoryEntries(directory)
            .pipe(Effect.tap(() => Effect.sync(() => enumerated.push(directory)))),
        readLink: (file) =>
          Effect.sync(() => calls.set(file, (calls.get(file) ?? 0) + 1)).pipe(
            Effect.andThen(fs.readLink(file)),
          ),
      });
      const select = Effect.gen(function* () {
        const current = yield* captureNativeDirectoryNames(native, { includeLinks: true });
        return yield* selectNativeLinkCandidates(new Map([[native, current]]), [first]);
      });
      const run = Effect.gen(function* () {
        const versions = yield* ReadableFileVersions;
        const supported =
          (yield* versions?.directoryVersion?.(native) ?? Effect.succeed(undefined)) !== undefined;
        const initial = yield* select;
        expect(initial(native, "old-name")).toBe(true);
        expect(initial(native, "other")).toBe(false);
        expect(initial(native, "indirect")).toBe(false);
        expect(initial(native, "copied")).toBe(true);
        expect(enumerated.filter((directory) => directory === native)).toHaveLength(1);
        expect(enumerated.filter((directory) => directory === store)).toHaveLength(1);
        expect(calls.get(copied) ?? 0).toBe(0);
        expect(calls.get(sibling)).toBe(1);
        // The first result has no native version. A new caller must sample a
        // same-name link changed before collecting the first reusable census.
        yield* fs.remove(chain);
        yield* fs.symlink(first, chain);
        const candidates = yield* select;
        expect(candidates(native, "old-name")).toBe(true);
        expect(candidates(native, "other")).toBe(false);
        expect(candidates(native, "indirect")).toBe(true);
        expect(yield* fs.readLink(chain)).toBe(first);
        const again = yield* select;
        expect(again(native, "other")).toBe(false);
        expect(calls.get(sibling) ?? 0).toBe(supported ? 2 : 3);
        // Parent changes can redirect this sibling without changing the containing native link.
        yield* fs.remove(path.dirname(second), { recursive: true });
        yield* fs.symlink(path.dirname(first), path.dirname(second));
        expect((yield* select)(native, "other")).toBe(true);
        expect(calls.get(sibling) ?? 0).toBe(supported ? 2 : 4);
        // Replacing the link with the same name must invalidate its immediate spelling.
        yield* fs.remove(chain);
        yield* fs.symlink(legacy, chain);
        expect((yield* select)(native, "indirect")).toBe(false);
        expect(calls.get(sibling) ?? 0).toBe(supported ? 3 : 5);
        // A witness tied to the source port says nothing about a staged filesystem.
        const separate = yield* select.pipe(
          Effect.provideService(FileSystem.FileSystem, { ...actual }),
        );
        expect(separate(native, "indirect")).toBe(true);
        expect(calls.get(sibling) ?? 0).toBe(supported ? 3 : 5);
      });
      yield* withWorkspaceDirectoryReads({}, run).pipe(
        Effect.provide(
          ReadableFileVersionsLive.pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, actual)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "a finite location captures the current selected link and accepts directory names only from their source",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const link = path.join(root, "alias");
      for (const name of ["one", "two"]) yield* fs.makeDirectory(path.join(root, name));
      yield* fs.symlink("one", link);
      const links: string[] = [];
      const directories: string[] = [];
      const selected = FileSystem.make({
        ...fs,
        readLink: (target) =>
          Effect.sync(() => links.push(target)).pipe(Effect.andThen(fs.readLink(target))),
        readDirectory: (target, options) =>
          Effect.sync(() => directories.push(target)).pipe(
            Effect.andThen(fs.readDirectory(target, options)),
          ),
      });
      const run = Effect.gen(function* () {
        const listing = yield* captureNativeDirectoryNames(root, {
          includeLinks: true,
        });
        const capture = (names = listing) =>
          Effect.gen(function* () {
            const selection = yield* captureNativeLocationSet({
              entries: [link, link],
              listedDirectories: new Map([[root, names]]),
            });
            return yield* selection.entry(link);
          });
        // Change the selected entry before its first use. The earlier literal cannot describe it.
        yield* fs.remove(link);
        yield* fs.symlink("two", link);
        links.length = 0;
        directories.length = 0;
        expect((yield* capture()).linkTarget).toBe("two");
        expect(links.filter((name) => name === link)).toHaveLength(1);
        expect(directories).not.toContain(root);

        directories.length = 0;
        expect((yield* withWorkspaceDirectoryReads({}, capture())).linkTarget).toBe("two");
        expect(directories.filter((name) => name === root)).toHaveLength(1);
        const closed = yield* withWorkspaceDirectoryReads({}, captureNativeDirectoryNames(root));
        directories.length = 0;
        expect((yield* capture(closed)).linkTarget).toBe("two");
        expect(directories.filter((name) => name === root)).toHaveLength(1);
        directories.length = 0;

        const foreign = FileSystem.make({
          ...selected,
          readLink: (name) => (name === link ? Effect.succeed("one") : selected.readLink(name)),
        });
        expect(
          (yield* capture().pipe(Effect.provideService(FileSystem.FileSystem, foreign))).linkTarget,
        ).toBe("one");
        expect(directories.filter((name) => name === root)).toHaveLength(1);

        const another = yield* captureNativeDirectoryNames(path.join(root, "two"), {
          includeLinks: true,
        });
        directories.length = 0;
        expect((yield* capture(another)).linkTarget).toBe("two");
        expect(directories.filter((name) => name === root)).toHaveLength(1);
      });
      yield* withWorkspaceDirectoryReads({}, run).pipe(
        Effect.provide(
          ReadableFileVersionsLive.pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, selected)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "two candidate links to another store inspect its current shared source once and detect a redirected package",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const wanted = path.join(root, "store-a", "example", "src");
      const other = path.join(root, "store-b", "different", "src");
      const dirs = ["primary", "secondary"].map((name) => path.join(root, name));
      for (const directory of [wanted, other, ...dirs])
        yield* fs.makeDirectory(directory, { recursive: true });
      for (const directory of dirs) {
        yield* fs.symlink(other, path.join(directory, "other-name"));
        yield* fs.symlink(wanted, path.join(directory, "own-name"));
      }
      const inspected: string[] = [];
      const port = FileSystem.make({
        ...fs,
        lstat: (target) =>
          Effect.sync(() => inspected.push(target)).pipe(Effect.andThen(fs.lstat(target))),
      });
      const observe = Effect.gen(function* () {
        const listings = new Map(
          yield* Effect.forEach(dirs, (directory) =>
            captureNativeDirectoryNames(directory, {
              includeLinks: true,
            }).pipe(Effect.map((list) => [directory, list] as const)),
          ),
        );
        return yield* selectNativeLinkCandidates(listings, [wanted], true);
      });
      const check = Effect.gen(function* () {
        const versions = yield* ReadableFileVersions;
        const supported =
          (yield* versions?.directoryVersion?.(dirs[0] ?? root) ?? Effect.succeed(undefined)) !==
          undefined;
        const first = yield* observe;
        for (const directory of dirs) {
          expect(first(directory, "own-name")).toBe(true);
          expect(first(directory, "other-name")).toBe(!supported);
        }
        expect(inspected.filter((target) => target === other)).toHaveLength(supported ? 1 : 0);
        yield* fs.remove(path.dirname(other), { recursive: true });
        const absent = yield* observe;
        for (const directory of dirs) expect(absent(directory, "other-name")).toBe(!supported);
        yield* fs.symlink(path.dirname(wanted), path.dirname(other));
        const redirected = yield* observe;
        for (const directory of dirs) expect(redirected(directory, "other-name")).toBe(true);
      });
      yield* withWorkspaceDirectoryReads({}, check).pipe(
        Effect.provide(
          ReadableFileVersionsLive.pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "native link admission shares unchanged directory names and rejects a case-only rename of the same inode",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const link = path.join(root, "review");
      const renamed = path.join(root, "Review");
      yield* fs.symlink("missing-source", link);
      // This host resolves both spellings to the occupied link even on a case-sensitive test volume.
      let stored = link;
      const physical = (file: string) => (file === link ? stored : file);
      let listings = 0;
      const port = FileSystem.make({
        ...fs,
        lstat: (file) => fs.lstat(physical(file)),
        stat: (file) => fs.stat(physical(file)),
        readLink: (file) => fs.readLink(physical(file)),
        readDirectory: (dir, options) =>
          fs.readDirectory(dir, options).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (dir === root) listings++;
              }),
            ),
          ),
      });
      const run = Effect.gen(function* () {
        const versions = yield* ReadableFileVersions;
        const supported =
          (yield* versions?.directoryVersion?.(root) ?? Effect.succeed(undefined)) !== undefined;
        const selected = yield* resolveObservedNativeEntry(link);
        const ordinary = yield* resolveObservedNativeEntry(link);
        expect(selected.address.entryPath).toBe(link);
        expect(sameObservedNativeEntry(selected, ordinary)).toBe(true);
        expect(listings).toBe(supported ? 1 : 2);

        const before = yield* fs.lstat(link);
        yield* fs.rename(link, link + "-moving");
        yield* fs.rename(link + "-moving", renamed);
        stored = renamed;
        expect((yield* fs.lstat(renamed)).ino).toEqual(before.ino);
        const after = yield* resolveObservedNativeEntry(link);
        expect(after.address.linkTarget).toBe(selected.address.linkTarget);
        expect(after.address.entryPath).toBe(renamed);
        expect(sameObservedNativeEntry(selected, after)).toBe(false);
        expect(listings).toBe(supported ? 2 : 3);
      });
      yield* withWorkspaceDirectoryReads({}, run).pipe(
        Effect.provide(
          ReadableFileVersionsLive.pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
