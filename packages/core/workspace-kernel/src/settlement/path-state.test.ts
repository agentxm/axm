import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { NativePlatformTest } from "../locations/testing.js";
import {
  observeAncestorRoute,
  observeNativeRoute,
  observePathEntry,
  observePathState,
  observePathStateExcept,
} from "./path-state.js";

/** A file, a nested directory tree, a symlink and an absent path under a fresh root. */
const entries = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();
  const tree = path.join(root, "tree");
  yield* fs.makeDirectory(path.join(tree, "entry", "nested"), { recursive: true });
  yield* fs.writeFileString(path.join(tree, "entry", "nested", "deep.txt"), "deep");
  yield* fs.writeFileString(path.join(tree, "entry", "one.txt"), "one");
  yield* fs.writeFileString(path.join(tree, "entry-sibling"), "sibling");
  yield* fs.writeFileString(path.join(tree, "other.txt"), "other");
  const file = path.join(tree, "other.txt");
  const link = path.join(root, "link");
  yield* fs.symlink(tree, link);
  return { fs, path, root, tree, file, link, absent: path.join(root, "absent") };
});

it.effect("observes only the root entry exactly as the full observation reports it", () =>
  Effect.gen(function* () {
    const { fs, path, tree, file, link, absent } = yield* entries;
    for (const target of [file, tree, link, absent]) {
      expect(yield* observePathEntry(fs, path, target)).toBe(
        (yield* observePathState(fs, path, target)).get(""),
      );
    }
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect("omits one child subtree only from a directory whose root matches", () =>
  Effect.gen(function* () {
    const { fs, path, tree } = yield* entries;
    const full = yield* observePathState(fs, path, tree);
    const root = full.get("");
    const without = (name: string) =>
      new Map([...full].filter(([key]) => key !== name && !key.startsWith(`${name}${path.sep}`)));
    expect([...(yield* observePathStateExcept(fs, path, tree, "entry", root))]).toEqual([
      ...without("entry"),
    ]);
    expect([...(yield* observePathStateExcept(fs, path, tree, "entry"))]).toEqual([
      ...without("entry"),
    ]);
    // A non-matching root changes nothing.
    expect([
      ...(yield* observePathStateExcept(fs, path, tree, "entry", "directory:other")),
    ]).toEqual([...full]);
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

/** Today's route baseline: both full ancestor walks, merged with the root walk's values winning. */
const mergedWalks = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  target: string,
  nativeRoot: string,
) =>
  Effect.gen(function* () {
    return new Map([
      ...(yield* observeAncestorRoute(fs, path, target)),
      ...(yield* observeAncestorRoute(fs, path, nativeRoot)),
    ]);
  });

it.effect("builds the same route baseline while walking ancestors above the root once", () =>
  Effect.gen(function* () {
    const { fs, path, root, tree } = yield* entries;
    const cases: ReadonlyArray<readonly [string, string]> = [
      [path.join(tree, "entry", "nested", "deep.txt"), tree],
      [path.join(tree, "entry", "missing", "leaf.txt"), tree],
      [tree, tree],
      [path.join(tree, "other.txt"), path.parse(tree).root],
      [path.join(root, "outside.txt"), tree],
      [path.join(`${tree}-suffix`, "file.txt"), tree],
    ];
    for (const [target, nativeRoot] of cases) {
      expect([...(yield* observeNativeRoute(fs, path, target, nativeRoot))]).toEqual([
        ...(yield* mergedWalks(fs, path, target, nativeRoot)),
      ]);
    }
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
