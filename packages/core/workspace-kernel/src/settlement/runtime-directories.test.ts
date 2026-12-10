import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import {
  captureContainerIdentity,
  admitDirectoryCreation,
  NativeEntryRemoval,
  resolveNativeReferent,
} from "../locations/index.js";
import { CanonicalNativePathLive } from "../locations/live.js";
import { NativePlatformTest } from "../locations/testing.js";
import {
  createWorkspaceDirectories,
  removeEmptyRuntimeDirectories,
} from "./runtime-directories.js";

const platform = Layer.provideMerge(CanonicalNativePathLive, NativePlatformTest);

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const removal = yield* NativeEntryRemoval;
  const root = yield* fs
    .makeTempDirectoryScoped({ prefix: "axm-native-removal-" })
    .pipe(Effect.flatMap(resolveNativeReferent));
  return { fs, path, removal, root };
});

/** The lock scratch call shape: a runtime directory beneath a workspace directory. */
const scratchArgs = (path: Path.Path, root: string) => ({
  nativeRoot: root,
  workspaceDir: path.join(root, "scratch"),
  identityOwnerRoot: root,
  target: path.join(root, "scratch", "tmp"),
});

describe("empty runtime directory removal", () => {
  it.effect.each([false, true])(
    "checks the workspace root again after scratch removal, replay the prior root stat: %s",
    (replay) =>
      Effect.gen(function* () {
        const { fs, path, removal, root } = yield* fixture;
        const workspace = path.join(root, "workspace"),
          previous = workspace + "-old";
        const runtime = path.join(workspace, ".axm"),
          scratch = path.join(runtime, "tmp");
        yield* fs.makeDirectory(workspace);
        const created = yield* createWorkspaceDirectories({
          nativeRoot: workspace,
          workspaceDir: runtime,
          target: scratch,
        });
        const priorRoot = yield* fs.stat(workspace);
        let replaced = false;
        const attempted: string[] = [];
        const rootReads: string[] = [];
        const source: FileSystem.FileSystem = {
          ...fs,
          stat: (name) =>
            Effect.suspend(() => {
              if (name === workspace && replaced) {
                rootReads.push(name);
                if (replay) return Effect.succeed(priorRoot);
              }
              return fs.stat(name);
            }),
        };
        const replacing = NativeEntryRemoval.of({
          ...removal,
          removeEmptyDirectory: (target) =>
            Effect.gen(function* () {
              attempted.push(target);
              yield* removal.removeEmptyDirectory(target);
              if (target === scratch) {
                yield* fs.rename(workspace, previous);
                yield* fs.makeDirectory(workspace);
                yield* fs.rename(path.join(previous, ".axm"), runtime);
                replaced = true;
              }
            }),
        });
        yield* removeEmptyRuntimeDirectories(created).pipe(
          Effect.provideService(NativeEntryRemoval, replacing),
          Effect.provideService(FileSystem.FileSystem, source),
        );
        expect(rootReads).toEqual([workspace]);
        expect(attempted).toEqual(replay ? [scratch, runtime] : [scratch]);
        expect(yield* fs.exists(runtime)).toBe(!replay);
        expect(yield* fs.readDirectory(previous)).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("preserves a foreign child added after directory identity verification", () =>
    Effect.gen(function* () {
      const { fs, path, removal, root } = yield* fixture;
      const directory = path.join(root, "owned");
      yield* fs.makeDirectory(directory);
      const identity = yield* captureContainerIdentity({ nativeRoot: root, target: directory });
      const attempted = yield* Ref.make(false);
      const raced = NativeEntryRemoval.of({
        ...removal,
        removeEmptyDirectory: (target) =>
          Effect.gen(function* () {
            expect(target).toBe(directory);
            yield* Ref.set(attempted, true);
            yield* fs.writeFileString(path.join(target, "foreign"), "arrived after proof");
            yield* removal.removeEmptyDirectory(target);
          }),
      });
      yield* removeEmptyRuntimeDirectories([identity]).pipe(
        Effect.provideService(NativeEntryRemoval, raced),
      );
      expect(yield* Ref.get(attempted)).toBe(true);
      expect(yield* fs.readFileString(path.join(directory, "foreign"))).toBe("arrived after proof");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});

describe("runtime directory proof", () => {
  it.effect.each([false, true])(
    "an exclusive child keeps the selected workspace root, replay the previous root identity: %s",
    (replay) =>
      Effect.gen(function* () {
        const { fs, path, root: fixtureRoot } = yield* fixture;
        const root = path.join(fixtureRoot, "workspace");
        const original = path.join(fixtureRoot, "original");
        const child = path.join(root, ".axm");
        yield* fs.makeDirectory(root);
        const prior = yield* fs.lstat(root);
        const selected = yield* captureContainerIdentity({ nativeRoot: root, target: root });
        yield* fs.rename(root, original);
        yield* fs.makeDirectory(root);
        yield* fs.writeFileString(path.join(root, "neighbor"), "preserve");
        const current = yield* fs.lstat(root);
        expect(current.ino).not.toEqual(prior.ino);
        const checked: string[] = [];
        const port: FileSystem.FileSystem = {
          ...fs,
          lstat: (file) =>
            Effect.suspend(() => {
              if (file === root) {
                checked.push(file);
                if (replay) return Effect.succeed(prior);
              }
              return fs.lstat(file);
            }),
        };
        const allowed = yield* admitDirectoryCreation(child, root, root, selected).pipe(
          Effect.provideService(FileSystem.FileSystem, port),
        );
        if (allowed) yield* fs.makeDirectory(child);
        expect(checked).toEqual([root]);
        expect(allowed).toBe(replay);
        expect(yield* fs.exists(child)).toBe(replay);
        expect(yield* fs.readDirectory(original)).toEqual([]);
        expect(yield* fs.readFileString(path.join(root, "neighbor"))).toBe("preserve");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each([
    "unchanged",
    "replaced parent",
    "competing workspace",
    "competing leaf",
  ] as const)(
    "exclusive directory creation checks the physical parent after reading its workspace marker: %s",
    (mode) =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const args = scratchArgs(path, root);
        const runtime = args.workspaceDir;
        const marker = path.join(runtime, "axm.json");
        const moved = runtime + "-previous";
        const outside = yield* fs.makeTempDirectoryScoped();
        yield* fs.makeDirectory(runtime);
        let inspected = false;
        const attempts: string[] = [];
        const leafBeforeMkdir: string[] = [];
        const port: FileSystem.FileSystem = {
          ...fs,
          lstat: (file) =>
            Effect.gen(function* () {
              if (!attempts.length && file === args.target) leafBeforeMkdir.push(file);
              return yield* fs.lstat(file);
            }),
          exists: (file) =>
            Effect.gen(function* () {
              if (!inspected && file === marker) {
                inspected = true;
                if (mode === "replaced parent") {
                  yield* fs.rename(runtime, moved);
                  yield* fs.makeDirectory(runtime);
                  yield* fs.writeFileString(path.join(runtime, "neighbor"), "preserve");
                }
                if (mode === "competing workspace") yield* fs.writeFileString(marker, "workspace");
                if (mode === "competing leaf") yield* fs.symlink(outside, args.target);
              }
              return yield* fs.exists(file);
            }),
          makeDirectory: (file, options) =>
            Effect.gen(function* () {
              attempts.push(file);
              return yield* fs.makeDirectory(file, options);
            }),
        };
        const result = yield* createWorkspaceDirectories(args).pipe(
          Effect.provideService(FileSystem.FileSystem, port),
          Effect.result,
        );
        expect(inspected).toBe(true);
        if (mode === "unchanged") {
          expect(result._tag).toBe("Success");
          expect(attempts).toEqual([args.target]);
          expect(leafBeforeMkdir).toEqual([]);
          expect(yield* fs.readDirectory(args.target)).toEqual([]);
        } else {
          expect(result._tag).toBe("Failure");
          if (mode === "competing leaf") {
            expect(yield* fs.readLink(args.target)).toBe(outside);
            expect(yield* fs.readDirectory(outside)).toEqual([]);
          } else {
            expect(attempts).toEqual([]);
            expect(yield* fs.exists(args.target)).toBe(false);
            if (mode === "replaced parent") {
              expect(yield* fs.readFileString(path.join(runtime, "neighbor"))).toBe("preserve");
              expect(yield* fs.readDirectory(moved)).toEqual([]);
            } else expect(yield* fs.readFileString(marker)).toBe("workspace");
          }
        }
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );
  it.effect(
    "lock preparation observes its exclusive leaf once and retains its identity for cleanup",
    () =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const args = scratchArgs(path, root);
        let created = false;
        const statuses: string[] = [];
        const observe = (method: string, target: string) =>
          Effect.sync(() => {
            if (created && target === args.target) statuses.push(method);
          });
        const port = FileSystem.make({
          ...fs,
          makeDirectory: (target, options) =>
            fs.makeDirectory(target, options).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (target === args.target) created = true;
                }),
              ),
            ),
          lstat: (target) => observe("lstat", target).pipe(Effect.andThen(fs.lstat(target))),
          stat: (target) => observe("stat", target).pipe(Effect.andThen(fs.stat(target))),
        });
        const owned = yield* createWorkspaceDirectories(args).pipe(
          Effect.provideService(FileSystem.FileSystem, port),
        );
        expect(owned.map((identity) => identity.target)).toEqual([args.workspaceDir, args.target]);
        expect(statuses).toEqual(["lstat"]);
        yield* removeEmptyRuntimeDirectories(owned);
        expect(yield* fs.exists(args.workspaceDir)).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each([false, true])(
    "the final directory verifies its own ordinary anchor once after creation, replacement: %s",
    (replace) =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const anchor = path.join(root, "workspace");
        yield* fs.makeDirectory(anchor);
        const args = scratchArgs(path, anchor);
        let recorded = false;
        const observations: string[] = [];
        const count = (operation: string, file: string) => {
          if (recorded && file === anchor) observations.push(operation);
        };
        const io = FileSystem.make({
          ...fs,
          stat: (file) =>
            Effect.suspend(() => {
              count("stat", file);
              return fs.stat(file);
            }),
          lstat: (file) =>
            Effect.suspend(() => {
              count("lstat", file);
              return fs.lstat(file);
            }),
        });
        const result = yield* createWorkspaceDirectories({
          ...args,
          record: (identity) =>
            Effect.gen(function* () {
              if (identity.target !== args.target) return;
              if (replace) {
                yield* fs.rename(anchor, path.join(root, "old"));
                yield* fs.makeDirectory(args.target, { recursive: true });
                yield* fs.writeFileString(path.join(args.target, "foreign"), "preserved");
              }
              recorded = true;
            }).pipe(Effect.orDie),
        }).pipe(Effect.provideService(FileSystem.FileSystem, io), Effect.result);
        expect(recorded).toBe(true);
        expect(observations).toEqual(["stat"]);
        expect(result._tag).toBe(replace ? "Failure" : "Success");
        if (replace && result._tag === "Failure") {
          expect(result.failure.cause).toBe("runtime-parent-changed");
          expect(yield* fs.readFileString(path.join(args.target, "foreign"))).toBe("preserved");
        }
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "a replaced existing ancestor stops the next mkdir after the first component was published",
    () =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const anchor = path.join(root, "existing"),
          one = path.join(anchor, "one"),
          two = path.join(one, "two");
        yield* fs.makeDirectory(anchor);
        const result = yield* createWorkspaceDirectories({
          nativeRoot: root,
          workspaceDir: path.join(root, ".axm"),
          target: two,
          record: (identity) =>
            Effect.gen(function* () {
              if (identity.target !== one) return;
              yield* fs.rename(anchor, anchor + "-previous");
              yield* fs.makeDirectory(one, { recursive: true });
              yield* fs.writeFileString(path.join(one, "foreign"), "kept");
            }).pipe(Effect.orDie),
        }).pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        expect(yield* fs.readDirectory(one)).toEqual(["foreign"]);
        expect(yield* fs.readDirectory(path.join(anchor + "-previous", "one"))).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each(["axm.json", ".axm", "redirect"] as const)(
    "a child nomination rechecks a foreign ancestor changed while its new parent was journaled: %s",
    (change) =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const ancestor = path.join(root, "existing"),
          parent = path.join(ancestor, "parent");
        const child = path.join(parent, "child"),
          outside = yield* fs.makeTempDirectoryScoped();
        yield* fs.makeDirectory(ancestor);
        const nominated: string[] = [];
        const result = yield* createWorkspaceDirectories({
          nativeRoot: root,
          workspaceDir: path.join(root, ".axm"),
          target: child,
          prepare: (entry) =>
            Effect.sync(() => {
              nominated.push(entry);
            }),
          record: (identity) =>
            Effect.gen(function* () {
              if (identity.target !== parent) return;
              if (change === "redirect") {
                yield* fs.rename(ancestor, ancestor + "-original");
                yield* fs.symlink(outside, ancestor);
              } else {
                yield* fs.writeFileString(path.join(ancestor, change), "foreign state");
              }
            }).pipe(Effect.orDie),
        }).pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        expect(nominated).toEqual([parent]);
        expect(yield* fs.exists(child)).toBe(false);
        if (change === "redirect") expect(yield* fs.readDirectory(outside)).toEqual([]);
        else expect(yield* fs.readFileString(path.join(ancestor, change))).toBe("foreign state");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("a foreign route is refused before asking the transaction journal to claim it", () =>
    Effect.gen(function* () {
      const { fs, path, root } = yield* fixture;
      const nested = path.join(root, "nested");
      yield* fs.makeDirectory(nested);
      yield* fs.writeFileString(path.join(nested, "axm.json"), "foreign");
      const requested: string[] = [];
      const result = yield* createWorkspaceDirectories({
        nativeRoot: root,
        workspaceDir: path.join(root, ".axm"),
        target: path.join(nested, "child"),
        prepare: (entry) =>
          Effect.sync(() => {
            requested.push(entry);
          }),
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(requested).toEqual([]);
      expect(yield* fs.readDirectory(nested)).toEqual(["axm.json"]);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("a workspace marker installed while preparing the parent refuses the child mkdir", () =>
    Effect.gen(function* () {
      const { fs, path, root } = yield* fixture;
      const args = scratchArgs(path, root);
      const marker = path.join(args.workspaceDir, "axm.json");
      const result = yield* createWorkspaceDirectories({
        ...args,
        prepare: (target) =>
          target === args.target ? fs.writeFileString(marker, "foreign") : Effect.void,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readDirectory(args.workspaceDir)).toEqual(["axm.json"]);
      expect(yield* fs.readFileString(marker)).toBe("foreign");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("a parent replaced while preparing the write is refused before mkdir", () =>
    Effect.gen(function* () {
      const { fs, path, root } = yield* fixture;
      const args = scratchArgs(path, root);
      const old = args.workspaceDir + "-previous";
      const result = yield* createWorkspaceDirectories({
        ...args,
        prepare: (target) =>
          target === args.target
            ? fs
                .rename(args.workspaceDir, old)
                .pipe(
                  Effect.andThen(fs.makeDirectory(args.workspaceDir)),
                  Effect.andThen(
                    fs.writeFileString(path.join(args.workspaceDir, "foreign"), "kept"),
                  ),
                )
            : Effect.void,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readDirectory(args.workspaceDir)).toEqual(["foreign"]);
      expect(yield* fs.readDirectory(old)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses the next mkdir inside a competing replacement of its created parent", () =>
    Effect.gen(function* () {
      const { fs, path, root } = yield* fixture;
      const args = scratchArgs(path, root);
      const old = args.workspaceDir + "-original";
      const result = yield* createWorkspaceDirectories({
        ...args,
        record: (identity) =>
          identity.target === args.workspaceDir
            ? fs
                .rename(args.workspaceDir, old)
                .pipe(
                  Effect.andThen(fs.makeDirectory(args.workspaceDir)),
                  Effect.andThen(
                    fs.writeFileString(path.join(args.workspaceDir, "foreign"), "kept"),
                  ),
                )
            : Effect.void,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readDirectory(old)).toEqual([]);
      expect(yield* fs.readDirectory(args.workspaceDir)).toEqual(["foreign"]);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "a replacement of the final directory during journal recording refuses the creation",
    () =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const args = scratchArgs(path, root);
        const old = args.target + "-original";
        const result = yield* createWorkspaceDirectories({
          ...args,
          record: (identity) =>
            identity.target === args.target
              ? fs
                  .rename(args.target, old)
                  .pipe(
                    Effect.andThen(fs.makeDirectory(args.target)),
                    Effect.andThen(fs.writeFileString(path.join(args.target, "foreign"), "kept")),
                  )
              : Effect.void,
        }).pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        expect(yield* fs.readDirectory(old)).toEqual([]);
        expect(yield* fs.readFileString(path.join(args.target, "foreign"))).toBe("kept");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "a new workspace marker after the last directory is recorded refuses the completed route",
    () =>
      Effect.gen(function* () {
        const { fs, path, root } = yield* fixture;
        const owner = path.join(root, "owned"),
          target = path.join(owner, "leaf");
        const marker = path.join(owner, "axm.json");
        let writes = 0;
        const result = yield* createWorkspaceDirectories({
          nativeRoot: root,
          workspaceDir: path.join(root, ".axm"),
          target,
          record: (identity) =>
            identity.target === target
              ? fs.writeFileString(marker, "{}").pipe(
                  Effect.tap(() =>
                    Effect.sync(() => {
                      writes++;
                    }),
                  ),
                )
              : Effect.void,
        }).pipe(Effect.result);
        expect(writes).toBe(1);
        expect(result._tag).toBe("Failure");
        expect(yield* fs.readFileString(marker)).toBe("{}");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses an existing runtime directory symlinked outside the native root", () =>
    Effect.gen(function* () {
      const { fs, path, root } = yield* fixture;
      const args = scratchArgs(path, root);
      const outside = yield* fs.makeTempDirectoryScoped({ prefix: "axm-native-outside-" });
      yield* fs.makeDirectory(args.workspaceDir);
      yield* fs.symlink(outside, args.target);
      const result = yield* createWorkspaceDirectories(args).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readDirectory(outside)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});
