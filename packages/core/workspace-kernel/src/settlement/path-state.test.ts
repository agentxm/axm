import { expect, it, vi } from "@effect/vitest";
import { Hash } from "node:crypto";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { NativePlatformTest } from "../locations/testing.js";
import {
  matchesRestorationSource,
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

it.effect(
  "selects a preimage from one native entry status and only reads a link spelling for a link",
  () =>
    Effect.gen(function* () {
      const { fs, path, file, link, absent } = yield* entries;
      const calls: string[] = [];
      const port = {
        ...fs,
        lstat: (name: string) =>
          Effect.suspend(() => {
            calls.push("lstat");
            return fs.lstat(name);
          }),
        stat: (name: string) =>
          Effect.suspend(() => {
            calls.push("stat");
            return fs.stat(name);
          }),
        readLink: (name: string) =>
          Effect.suspend(() => {
            calls.push("readLink");
            return fs.readLink(name);
          }),
        readFile: (name: string) =>
          Effect.suspend(() => {
            calls.push("readFile");
            return fs.readFile(name);
          }),
      };
      const read = (name: string) => observePathEntry(port, path, name);
      expect(yield* read(absent)).toBe("absent");
      expect(calls.splice(0)).toEqual(["lstat"]);
      expect(yield* read(file)).toMatch(/^file:/u);
      expect(calls.splice(0)).toEqual(["lstat", "readFile"]);
      yield* fs.remove(link);
      yield* fs.symlink(absent, link);
      expect(yield* read(link)).toBe(`link:${absent}`);
      expect(calls.splice(0)).toEqual(["lstat", "readLink"]);
      yield* fs.remove(file);
      yield* fs.symlink(link, file);
      expect(yield* read(file)).toBe(`link:${link}`);
      expect(calls).toEqual(["lstat", "readLink"]);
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

it.effect(
  "one physical route resolves ordinary ancestor spellings and observes redirected or replaced parents afresh",
  () =>
    Effect.gen(function* () {
      const { fs, path, root, tree } = yield* entries;
      const directory = yield* fs.realPath(path.join(tree, "entry", "nested"));
      const source = path.join(directory, "deep.txt");
      const route = (port: FileSystem.FileSystem) => observeAncestorRoute(port, path, source);
      // Independent native baseline: select every parent by its followed identity and real spelling.
      const baseline = Effect.gen(function* () {
        const answer = new Map<string, string>();
        let parent = path.dirname(source);
        while (true) {
          const info = yield* fs.stat(parent);
          const inode = Option.getOrThrow(info.ino);
          const birth = Option.getOrThrow(info.birthtime);
          answer.set(
            parent,
            (yield* fs.realPath(parent)) + `:${info.dev}:${inode}:${birth.getTime()}:${info.mode}`,
          );
          const next = path.dirname(parent);
          if (next === parent) return answer;
          parent = next;
        }
      });
      const physical: string[] = [];
      const statuses: string[] = [];
      const port = {
        ...fs,
        realPath: (file: string) =>
          Effect.sync(() => physical.push(file)).pipe(Effect.andThen(fs.realPath(file))),
        stat: (file: string) =>
          Effect.sync(() => statuses.push(file)).pipe(Effect.andThen(fs.stat(file))),
        lstat: (file: string) =>
          Effect.sync(() => statuses.push(file)).pipe(Effect.andThen(fs.lstat(file))),
      };
      const original = yield* route(port);
      expect(original).toEqual(yield* baseline);
      expect(physical.splice(0)).toEqual([directory]);
      expect(statuses.splice(0)).toEqual([...original.keys()]);
      const ancestor = path.dirname(directory);
      const moved = path.join(root, "moved");
      yield* fs.rename(ancestor, moved);
      yield* fs.symlink(moved, ancestor);
      const redirected = yield* route(port);
      expect(redirected).toEqual(yield* baseline);
      expect(redirected.get(directory)).not.toEqual(original.get(directory));
      expect(physical.splice(0)).toContain(ancestor);
      yield* fs.remove(ancestor);
      yield* fs.makeDirectory(directory, { recursive: true });
      const replacement = yield* route(port);
      expect(replacement).toEqual(yield* baseline);
      expect(replacement.get(ancestor)).not.toEqual(original.get(ancestor));
      expect(physical).toEqual([directory]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "restoration compares typed trees and both byte sources without hashing or accepting unreadable descendants",
  () =>
    Effect.gen(function* () {
      const { fs, path, root } = yield* entries;
      const actual = path.join(root, "staged"),
        backup = path.join(root, "backup");
      for (const tree of [actual, backup]) {
        yield* fs.makeDirectory(path.join(tree, "nested"), { recursive: true });
        yield* fs.writeFileString(path.join(tree, "nested", "body"), "same");
        yield* fs.symlink("nested", path.join(tree, "alias"));
      }
      const opened: string[] = [];
      let refuse = false;
      const port = {
        ...fs,
        readFile: (file: string) =>
          Effect.suspend(() => {
            opened.push(file);
            return refuse ? fs.readFile(path.join(root, "unreadable")) : fs.readFile(file);
          }),
      };
      const sha = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(Hash.prototype, "digest")),
        (probe) => Effect.sync(() => probe.mockRestore()),
      );
      const check = matchesRestorationSource(port, path, actual, backup);
      expect(yield* check).toBe(true);
      expect(opened).toEqual([
        path.join(actual, "nested", "body"),
        path.join(backup, "nested", "body"),
      ]);
      refuse = true;
      expect(yield* check).toBe(false);
      refuse = false;
      yield* fs.writeFileString(path.join(backup, "nested", "body"), "edit");
      expect(yield* check).toBe(false);
      yield* fs.writeFileString(path.join(backup, "nested", "body"), "same");
      yield* fs.remove(path.join(backup, "alias"));
      // The previous hashes used identical inputs for a link and a regular file storing its representation.
      yield* fs.writeFileString(path.join(backup, "alias"), "symlink:nested");
      expect(yield* check).toBe(false);
      expect(sha).not.toHaveBeenCalled();
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
