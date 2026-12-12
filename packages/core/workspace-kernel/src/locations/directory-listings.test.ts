import { expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import {
  captureNativeDirectoryNames,
  selectDirectoryListings,
  CurrentDirectoryFacts,
  observeNativeContainerMembership,
  readNativeDirectoryNames,
} from "./directory-listings.js";
import { withWorkspaceDirectoryReads } from "./directory-listings.js";
import { ReadableFileVersions } from "./file-versions.js";
import { ReadableFileVersionsLive } from "./live.js";

const platform = ReadableFileVersionsLive.pipe(Layer.provideMerge(NodeServices.layer));

it.effect(
  "closure discovery confirms repeated directory names, observes a competing addition and reopens after settlement",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-directory-names-" });
      const native = yield* ReadableFileVersions;
      if (native?.directoryVersion === undefined)
        return yield* Effect.die("Expected the native directory version reader");
      const version = native.directoryVersion;
      const directory = path.join(root, "skills");
      yield* fs.makeDirectory(directory);
      yield* fs.writeFileString(path.join(directory, "old"), "original");
      let lists = 0;
      let probes = 0;
      const counted = {
        ...fs,
        readDirectory: (
          target: string,
          options?: Parameters<FileSystem.FileSystem["readDirectory"]>[1],
        ) =>
          fs.readDirectory(target, options).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                lists++;
              }),
            ),
          ),
      };
      const measured = {
        ...native,
        fileSystem: counted,
        directoryVersion: (target: string) =>
          version(target).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                probes++;
              }),
            ),
          ),
      };
      const read = readNativeDirectoryNames(directory).pipe(
        Effect.provideService(FileSystem.FileSystem, counted),
        Effect.provideService(ReadableFileVersions, measured),
      );
      const supports = yield* version(directory);
      const admission = {};
      yield* withWorkspaceDirectoryReads(
        admission,
        Effect.gen(function* () {
          expect(yield* read).toEqual(["old"]);
          expect([lists, probes]).toEqual([1, supports === undefined ? 1 : 2]);
          expect(yield* withWorkspaceDirectoryReads(admission, read)).toEqual(["old"]);
          expect(yield* withWorkspaceDirectoryReads(admission, read)).toEqual(["old"]);
          expect([lists, probes]).toEqual(supports === undefined ? [3, 1] : [1, 4]);
          yield* fs.writeFileString(
            path.join(directory, "competing"),
            "added outside the transaction",
          );
          expect([...(yield* read)].sort()).toEqual(["competing", "old"]);
          expect([lists, probes]).toEqual(supports === undefined ? [4, 1] : [2, 6]);
        }),
      );
      const finalProbes = probes;
      const finalLists = lists;
      yield* withWorkspaceDirectoryReads(admission, read);
      expect([lists, probes]).toEqual([
        finalLists + 1,
        finalProbes + (supports === undefined ? 1 : 2),
      ]);
      const foreign = { ...counted };
      yield* withWorkspaceDirectoryReads(
        admission,
        Effect.all([readNativeDirectoryNames(directory), readNativeDirectoryNames(directory)], {
          concurrency: 2,
        }),
      ).pipe(
        Effect.provideService(FileSystem.FileSystem, foreign),
        Effect.provideService(ReadableFileVersions, measured),
      );
      expect([lists, probes]).toEqual([
        finalLists + 3,
        finalProbes + (supports === undefined ? 1 : 2),
      ]);
    }).pipe(Effect.scoped, Effect.provide(platform)),
);

it.effect(
  "a searchable root rules out dormant local containers while changed, external and ambiguous roots keep their own evidence",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const present = path.join(root, ".present", "agents");
      const dormant = path.join(root, ".dormant", "agents");
      const outside = path.resolve(root, "..", "outside", "agents");
      yield* fs.makeDirectory(path.dirname(present));
      const parents = [present, dormant, outside];
      expect((yield* observeNativeContainerMembership(root, parents)).absent).toEqual(
        new Set([dormant]),
      );
      yield* fs.makeDirectory(path.dirname(dormant));
      expect((yield* observeNativeContainerMembership(root, parents)).absent).toEqual(new Set());
      yield* fs.remove(path.dirname(dormant));
      yield* fs.writeFileString(path.join(root, "非"), "");
      expect((yield* observeNativeContainerMembership(root, parents)).absent).toEqual(new Set());
      const missing = path.join(root, "missing");
      expect(
        (yield* observeNativeContainerMembership(missing, [
          path.join(missing, ".one"),
          path.join(missing, ".two"),
        ])).absent,
      ).toEqual(new Set());
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "only a current search of the exact directory on the selected ports can serve a second reader",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      const nested = path.join(directory, "nested");
      yield* fs.makeDirectory(nested);
      const searched: string[] = [];
      const port = FileSystem.make({
        ...fs,
        stat: (file) => Effect.sync(() => searched.push(file)).pipe(Effect.andThen(fs.stat(file))),
      });
      let active = true;
      const confirmed = {
        fileSystem: port,
        path,
        searched: (file: string) => Effect.succeed(active && file === directory),
      };
      const scan = (folder: string) =>
        observeNativeContainerMembership(folder, [
          path.join(folder, "one", "settings"),
          path.join(folder, "two", "settings"),
        ]);
      yield* Effect.gen(function* () {
        expect((yield* scan(directory)).absent.size).toBe(2);
        expect((yield* scan(directory)).absent.size).toBe(2);
        expect(searched.splice(0)).toEqual([]);
        expect((yield* scan(nested)).absent.size).toBe(2);
        expect(searched.splice(0)).toEqual([nested + path.sep + "."]);
        for (const substituted of [
          { ...confirmed, fileSystem: fs },
          { ...confirmed, path: { ...path } },
        ]) {
          expect(
            (yield* scan(directory).pipe(Effect.provideService(CurrentDirectoryFacts, substituted)))
              .absent.size,
          ).toBe(2);
          expect(searched.splice(0)).toEqual([directory + path.sep + "."]);
        }
        active = false;
        yield* fs.makeDirectory(path.join(directory, "one"));
        expect((yield* scan(directory)).absent.size).toBe(1);
        expect(searched).toEqual([directory + path.sep + "."]);
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.provideService(CurrentDirectoryFacts, confirmed),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "a listing through a symlink followed by dot-dot belongs to the directory actually read",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const first = path.join(root, "one");
      const second = path.join(root, "two");
      yield* fs.makeDirectory(path.join(first, "child"), { recursive: true });
      yield* fs.makeDirectory(second);
      yield* fs.writeFileString(path.join(first, "actual"), "contents");
      yield* fs.writeFileString(path.join(second, "local"), "contents");
      const link = path.join(second, "link");
      yield* fs.symlink(path.join(first, "child"), link);
      const viaLink = link + path.sep + "..";
      const native = yield* fs.readDirectory(viaLink);
      const readParent = native.includes("actual") ? first : second;
      yield* withWorkspaceDirectoryReads(
        {},
        Effect.gen(function* () {
          const names = yield* captureNativeDirectoryNames(viaLink, { requireSearch: true });
          expect([...names.names].sort()).toEqual([...native].sort());
          expect((yield* selectDirectoryListings(new Map([[second, names]]))).size).toBe(0);
          const selected = yield* captureNativeDirectoryNames(viaLink, { requireSearch: true });
          expect([...selected.names].sort()).toEqual([...native].sort());
          expect([...(yield* readNativeDirectoryNames(second))].sort()).toEqual(["link", "local"]);
          yield* fs.writeFileString(path.join(readParent, "added"), "contents");
          expect(yield* readNativeDirectoryNames(viaLink)).toContain("added");
        }),
      );
    }).pipe(Effect.scoped, Effect.provide(platform)),
);
