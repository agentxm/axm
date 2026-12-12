/**
 * The selected root's resolution reported by a route assertion, against fresh
 * resolutions of the same root on a real filesystem.
 */
import { realpath } from "node:fs/promises";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { selectExistingWorkspaceRoot } from "./execution-directory.js";
import { CanonicalNativePathLive } from "./live.js";
import {
  CanonicalNativePath,
  NativeLocationError,
  resolveNativeReferent,
} from "./native-address.js";
import {
  NativeRootCaptureTiming,
  prepareNativeAuthorityRoots,
  admittedContentAddress,
  assertNativeMutationWithinRoots,
  captureNativeAuthorityRoots,
} from "./native-authority-roots.js";
import {
  admitAndCaptureContainerIdentity,
  captureContainerIdentity,
} from "./container-receipts.js";
import { NativePlatformTest } from "./testing.js";

const platform = Layer.provideMerge(CanonicalNativePathLive, NativePlatformTest);

/** The root reported for a mutation of `root/file.txt`, and the root resolved fresh. */
const reported = (root: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { root: selected } = yield* assertNativeMutationWithinRoots(
      [root],
      path.join(root, "file.txt"),
      "entry",
      root,
    );
    return {
      selected,
      physicalRoot: yield* resolveNativeReferent(root),
      linkTarget: Option.getOrUndefined(yield* fs.readLink(root).pipe(Effect.option)),
    };
  });

const temporaryRoot = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  return yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
});

describe("selected native root", () => {
  it.effect.each([
    "workspace",
    "external",
    "foreign port",
    "redirected alias",
    "replaced root",
  ] as const)(
    "receipt capture uses the current admitted leaf once and enforces bounded root and alias ownership: %s",
    (mode) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const temporary = yield* temporaryRoot;
        const ownerRoot = path.join(temporary, "workspace");
        const external = path.join(temporary, "config");
        yield* fs.makeDirectory(ownerRoot);
        yield* fs.makeDirectory(external);
        const selectedRoot = mode === "workspace" ? ownerRoot : external;
        const target = path.join(selectedRoot, "source.json");
        const alias = path.join(selectedRoot, "input.json");
        yield* fs.writeFileString(target, "{}");
        yield* fs.symlink("source.json", alias);
        const nativeRoots = [ownerRoot, external];
        const witnesses = yield* captureNativeAuthorityRoots(nativeRoots);
        const old = yield* captureContainerIdentity({
          nativeRoot: selectedRoot,
          ownerRoot,
          target,
          aliases: [alias],
        });
        if (mode === "replaced root") {
          yield* fs.rename(external, external + "-old");
          yield* fs.makeDirectory(external);
          yield* fs.link(path.join(external + "-old", "source.json"), target);
          yield* fs.symlink("source.json", alias);
        } else if (mode === "redirected alias") {
          yield* fs.writeFileString(path.join(selectedRoot, "foreign.json"), "{}");
          yield* fs.remove(alias);
          yield* fs.symlink("foreign.json", alias);
        }
        let targetReads = 0;
        const port: FileSystem.FileSystem = {
          ...fs,
          lstat: (name) =>
            Effect.suspend(() => {
              if (name === target) targetReads++;
              return fs.lstat(name);
            }),
        };
        const inherited = yield* CanonicalNativePath;
        const run = admitAndCaptureContainerIdentity({
          nativeRoots,
          ownerRoot,
          witnesses,
          target,
          aliases: [alias],
        });
        const checked =
          mode === "foreign port"
            ? run
            : run.pipe(Effect.provideService(CanonicalNativePath, undefined));
        const result = yield* checked.pipe(
          Effect.provideService(FileSystem.FileSystem, port),
          Effect.result,
        );
        if (mode === "replaced root")
          expect(result).toMatchObject({
            _tag: "Failure",
            failure: { cause: "native-root-changed" },
          });
        else if (mode === "redirected alias")
          expect(result).toMatchObject({
            _tag: "Failure",
            failure: { cause: "alias-does-not-address-container" },
          });
        else {
          expect(result).toMatchObject({ _tag: "Success", success: { identity: old } });
          if (mode === "foreign port" && inherited !== undefined) {
            expect(inherited.fileSystem).toBe(fs);
            expect(targetReads).toBeGreaterThan(1);
          } else expect(targetReads).toBe(1);
        }
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );
  it.effect.each([
    "unchanged",
    "absent",
    "appeared after admission",
    "different port",
    "different root",
    "redirected leaf",
    "changed file link count",
    "replaced parent",
  ] as const)(
    "a locked ordinary file confirms its admitted root and entry with current no-follow statuses: %s",
    (mode) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem,
          path = yield* Path.Path;
        const tmp = yield* temporaryRoot;
        const root = path.join(tmp, "workspace"),
          target = path.join(root, "instructions");
        const foreign = path.join(tmp, "foreign"),
          old = path.join(tmp, "prior");
        yield* fs.makeDirectory(root);
        if (mode !== "absent" && mode !== "appeared after admission")
          yield* fs.writeFileString(target, "original");
        yield* fs.writeFileString(foreign, "external");
        const statuses: string[] = [];
        let reportLinkedFile = false;
        const measured = FileSystem.make({
          ...fs,
          lstat: (file) =>
            fs.lstat(file).pipe(
              Effect.map((info) =>
                file === target && reportLinkedFile ? { ...info, nlink: Option.some(2n) } : info,
              ),
              Effect.tap(() =>
                Effect.sync(() => {
                  statuses.push(file);
                }),
              ),
            ),
        });
        yield* Effect.gen(function* () {
          const held = yield* assertNativeMutationWithinRoots([root], target, "content", root);
          statuses.length = 0;
          if (mode === "appeared after admission") yield* fs.writeFileString(target, "new");
          reportLinkedFile = mode === "changed file link count";
          if (mode === "redirected leaf") {
            yield* fs.rename(target, old);
            yield* fs.symlink(foreign, target);
          }
          if (mode === "replaced parent") {
            yield* fs.rename(root, old);
            yield* fs.makeDirectory(root);
            yield* fs.link(path.join(old, "instructions"), target);
          }
          const confirm = admittedContentAddress(
            held,
            mode === "different root" ? [tmp] : [root],
            target,
            root,
          );
          const picked = yield* mode === "different port"
            ? confirm.pipe(Effect.provideService(FileSystem.FileSystem, fs))
            : confirm;
          if (mode === "unchanged") {
            expect(picked).toBe(held.address);
            expect(statuses).toEqual([root, target]);
          } else {
            expect(picked).toBeUndefined();
            if (mode === "absent" || mode === "appeared after admission") {
              expect(statuses).toEqual([]);
              const fresh = yield* assertNativeMutationWithinRoots([root], target, "content", root);
              expect(fresh.address.kind).toBe(mode === "absent" ? "absent" : "file");
            }
            if (mode === "different port" || mode === "different root")
              expect(statuses).toEqual([]);
            if (mode === "replaced parent") expect(statuses).toEqual([root]);
            if (mode === "changed file link count") {
              expect(statuses).toEqual([root, target]);
              expect(
                yield* assertNativeMutationWithinRoots([root], target, "content", root).pipe(
                  Effect.flip,
                ),
              ).toMatchObject({ _tag: "NativeLocationError", reason: "hardlink" });
            }
            if (mode === "redirected leaf") {
              expect(statuses).toEqual([root, target]);
              expect(
                yield* assertNativeMutationWithinRoots([root], target, "content", root).pipe(
                  Effect.flip,
                ),
              ).toMatchObject({ _tag: "NativeLocationError", reason: "escape" });
            }
          }
          expect(yield* fs.readFileString(foreign)).toBe("external");
        }).pipe(
          Effect.provideService(CanonicalNativePath, undefined),
          Effect.provideService(FileSystem.FileSystem, measured),
        );
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "a missing target and its admitted root use one native root identity and spelling and reject a replacement",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem,
          path = yield* Path.Path;
        const temp = yield* temporaryRoot;
        const root = path.join(temp, "scope"),
          target = path.join(root, "missing", "subdir", "file");
        yield* fs.makeDirectory(root);
        let stats = 0,
          spellings = 0;
        const counted = FileSystem.make({
          ...fs,
          lstat: (file) =>
            Effect.suspend(() => {
              if (file === root) stats++;
              return fs.lstat(file);
            }),
        });
        const canonical = Object.assign(
          (file: string) =>
            Effect.tryPromise({
              try: () => {
                if (file === root) spellings++;
                return realpath(file);
              },
              catch: (cause) =>
                new NativeLocationError({ target: file, reason: "unreadable", cause }),
            }),
          { fileSystem: counted },
        );
        yield* Effect.gen(function* () {
          const execution = yield* selectExistingWorkspaceRoot(root);
          const witnesses = yield* yield* execution.provide(prepareNativeAuthorityRoots([root]));
          expect([stats, spellings]).toEqual([0, 1]);
          const previous = yield* execution.provide(captureNativeAuthorityRoots([root]));
          expect(previous).toEqual(witnesses);
          expect([stats, spellings]).toEqual([1, 2]);
          const deferred = yield* execution.provide(
            prepareNativeAuthorityRoots([root]).pipe(
              Effect.provideService(NativeRootCaptureTiming, "first-use"),
            ),
          );
          expect([stats, spellings]).toEqual([1, 2]);
          const foreign = yield* execution.provide(
            prepareNativeAuthorityRoots([root]).pipe(
              Effect.provideService(FileSystem.FileSystem, { ...counted }),
            ),
          );
          expect(yield* foreign).toEqual(witnesses);
          expect(stats).toBe(2);
          const select = assertNativeMutationWithinRoots([root], target, "entry", root, witnesses);
          stats = spellings = 0;
          expect((yield* select).address.kind).toBe("absent");
          expect([stats, spellings]).toEqual([1, 1]);
          yield* fs.rename(root, root + ".prior");
          yield* fs.makeDirectory(root);
          expect((yield* select.pipe(Effect.flip)).cause).toBe("native-root-changed");
          expect([stats, spellings]).toEqual([2, 2]);
          const pinnedBeforeReplacement = yield* yield* execution.provide(
            prepareNativeAuthorityRoots([root]),
          );
          const preserved = assertNativeMutationWithinRoots(
            [root],
            target,
            "entry",
            root,
            pinnedBeforeReplacement,
          );
          expect((yield* preserved.pipe(Effect.flip)).cause).toBe("native-root-changed");
          const newRoot = yield* deferred;
          expect(newRoot).not.toEqual(witnesses);
          expect(newRoot).toEqual(yield* captureNativeAuthorityRoots([root]));
          yield* fs.remove(root);
          yield* fs.symlink(root + ".prior", root);
          expect((yield* select.pipe(Effect.flip)).cause).toBe("native-root-changed");
          expect(yield* fs.exists(target)).toBe(false);
        }).pipe(
          Effect.provideService(FileSystem.FileSystem, counted),
          Effect.provideService(CanonicalNativePath, canonical),
        );
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );
  it.effect(
    "checks the one parent of a missing root once per admission and rejects a replacement",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const temp = yield* temporaryRoot;
        const parent = path.join(temp, "parent");
        const root = path.join(parent, "future");
        yield* fs.makeDirectory(parent);
        let checks = 0;
        const port = {
          ...fs,
          stat: (target: string) =>
            Effect.suspend(() => {
              if (target === parent) checks++;
              return fs.stat(target);
            }),
        };
        yield* Effect.gen(function* () {
          const captured = yield* captureNativeAuthorityRoots([root]);
          expect(checks).toBe(1);
          const admit = assertNativeMutationWithinRoots(
            [root],
            path.join(root, "file"),
            "entry",
            root,
            captured,
          );
          expect((yield* admit).nativeRoot).toBe(root);
          expect(checks).toBe(2);
          yield* fs.rename(parent, path.join(temp, "original"));
          yield* fs.makeDirectory(parent);
          expect((yield* admit.pipe(Effect.flip)).cause).toBe("native-root-changed");
          expect(checks).toBe(3);
          expect(yield* fs.readDirectory(parent)).toEqual([]);
        }).pipe(Effect.provideService(FileSystem.FileSystem, port));
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "the selected ordinary root supplies its observed identity once per admission and rejects a replacement",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const temp = yield* temporaryRoot;
        const root = path.join(temp, "capability");
        yield* fs.makeDirectory(root);
        let followed = 0;
        let entries = 0;
        const io = FileSystem.make({
          ...fs,
          stat: (file) =>
            fs.stat(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === root) followed++;
                }),
              ),
            ),
          lstat: (file) =>
            fs.lstat(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === root) entries++;
                }),
              ),
            ),
        });
        yield* Effect.gen(function* () {
          const witnesses = yield* captureNativeAuthorityRoots([root]);
          expect([entries, followed]).toEqual([1, 0]);
          // Both target selection and verification concern this same freshly observed directory.
          const admit = assertNativeMutationWithinRoots([root], root, "entry", root, witnesses);
          expect((yield* admit).root.physicalRoot).toBe(root);
          expect([entries, followed]).toEqual([2, 0]);
          yield* fs.rename(root, root + ".prior");
          yield* fs.makeDirectory(root);
          expect((yield* admit.pipe(Effect.flip)).cause).toBe("native-root-changed");
          expect([entries, followed]).toEqual([3, 0]);
        }).pipe(Effect.provideService(FileSystem.FileSystem, io));
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each(["existing", "missing"] as const)(
    "rejects a moved ancestor even when the %s target just proved its previous spelling and both pinned inodes survive",
    (state) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem,
          path = yield* Path.Path;
        const temporary = yield* temporaryRoot;
        const container = path.join(temporary, "container"),
          moved = container + "-moved";
        const parent = path.join(container, "owner"),
          root = path.join(parent, "root");
        const nested = path.join(root, "nested"),
          target = path.join(nested, "document");
        yield* fs.makeDirectory(nested, { recursive: true });
        if (state === "existing") yield* fs.writeFileString(target, "independent bytes");
        const before = [yield* fs.lstat(root), yield* fs.lstat(parent)].map((info) => info.ino);
        let changed = false;
        const spelling = Object.assign(
          (entry: string) =>
            Effect.gen(function* () {
              const physical = yield* fs
                .realPath(entry)
                .pipe(
                  Effect.mapError(
                    (cause) =>
                      new NativeLocationError({ target: entry, reason: "unreadable", cause }),
                  ),
                );
              if (!changed && entry === (state === "existing" ? target : nested)) {
                yield* fs.rename(container, moved).pipe(Effect.orDie);
                yield* fs.symlink(moved, container).pipe(Effect.orDie);
                changed = true;
              }
              return physical;
            }),
          { fileSystem: fs, spellsAncestors: true as const },
        );
        const pinned = yield* captureNativeAuthorityRoots([root]);
        const attempt = yield* assertNativeMutationWithinRoots(
          [root],
          target,
          "entry",
          root,
          pinned,
        ).pipe(Effect.provideService(CanonicalNativePath, spelling), Effect.result);
        expect(changed).toBe(true);
        expect(attempt._tag).toBe("Failure");
        expect([yield* fs.lstat(root), yield* fs.lstat(parent)].map((info) => info.ino)).toEqual(
          before,
        );
        expect(yield* fs.realPath(root)).toBe(path.join(moved, "owner", "root"));
        if (state === "existing")
          expect(yield* fs.readFileString(target)).toBe("independent bytes");
        else expect(yield* fs.exists(target)).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("does not report a root spelled through an aliased parent as ordinary", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temporary = yield* temporaryRoot;
      const parent = path.join(temporary, "physical");
      yield* fs.makeDirectory(path.join(parent, "root"), { recursive: true });
      yield* fs.symlink(parent, path.join(temporary, "alias"));
      const { selected, physicalRoot, linkTarget } = yield* reported(
        path.join(temporary, "alias", "root"),
      );
      expect(selected).toEqual({ physicalRoot, linkTarget, ordinary: false });
      expect(selected.physicalRoot).toBe(path.join(parent, "root"));
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});
