/**
 * Retirement cleanup at settlement: a retired original is discarded only when
 * its quarantine store and the retained entry still match what retirement
 * recorded. Retirement itself refuses an entry that changed after its
 * protection, whichever observation detects it. Real temporary directories
 * supply the identities compared.
 */
import { Hash } from "node:crypto";
import { getDefaultHighWaterMark } from "node:stream";
import { vi } from "vitest";
import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { resolveNativeReferent, resolveObservedNativeEntry } from "../locations/index.js";
import { CanonicalNativePathLive } from "../locations/live.js";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceRestorationError, WorkspaceSnapshotError } from "./errors.js";
import { runWorkspaceTransaction } from "./testing.js";
import {
  FootprintRecorder,
  makeFootprintRecorder,
  protectWorkspacePath,
  retireWorkspacePath,
  retireWorkspacePathIfPresent,
} from "./index.js";

import { WorkspaceTransactionScopeTest } from "./testing.js";

const platform = Layer.provideMerge(CanonicalNativePathLive, NativePlatformTest);

interface Retired {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly root: string;
  readonly store: string;
  readonly entry: string;
}

/**
 * Retire `<root>/<name>` (created by `create`) in a transaction that commits,
 * applying `beforeSettlement` once the transition has completed. `wrap` may
 * substitute the filesystem the transaction uses.
 */
const retireAndSettle = (
  name: string,
  create: (fs: FileSystem.FileSystem, target: string) => Effect.Effect<void, unknown>,
  beforeSettlement: (retired: Retired) => Effect.Effect<void, unknown>,
  wrap: (fs: FileSystem.FileSystem, retired: () => Retired | undefined) => FileSystem.FileSystem = (
    fs,
  ) => fs,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs
      .makeTempDirectoryScoped({ prefix: "axm-retirement-" })
      .pipe(Effect.flatMap(resolveNativeReferent));
    yield* fs.makeDirectory(path.join(root, ".axm"));
    const target = path.join(root, name);
    yield* create(fs, target).pipe(Effect.orDie);
    let retired: Retired | undefined;
    const transactionFs = wrap(fs, () => retired);
    const result = yield* runWorkspaceTransaction({
      claimDefaultTargets: false,
      transition: Effect.gen(function* () {
        yield* retireWorkspacePath(target);
        const storeName = (yield* fs.readDirectory(root)).find((entry) =>
          entry.startsWith(".axm-retired-"),
        );
        if (storeName === undefined) return yield* Effect.die("Expected a retirement store");
        const store = path.join(root, storeName);
        retired = { fs, path, root, store, entry: path.join(store, "entry") };
      }),
      validate: () =>
        retired === undefined ? Effect.void : beforeSettlement(retired).pipe(Effect.orDie),
    }).pipe(
      Effect.provide(
        WorkspaceTransactionScopeTest({
          workspaceDir: path.join(root, ".axm"),
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        }),
      ),
      Effect.provideService(FileSystem.FileSystem, transactionFs),
      Effect.result,
    );
    if (retired === undefined) return yield* Effect.die("Expected a retired entry");
    return { ...retired, target, result };
  });

const directoryWithFiles = (fs: FileSystem.FileSystem, target: string) =>
  Effect.gen(function* () {
    yield* fs.makeDirectory(target);
    yield* fs.writeFileString(`${target}/f1`, "f1");
    yield* fs.writeFileString(`${target}/f2`, "f2");
  });

/** Cleanup refusal: the named path is retained and reported. */
const expectRetained = Effect.fnUntraced(function* (
  settled: Effect.Success<ReturnType<typeof retireAndSettle>>,
  retained: string,
) {
  const result = settled.result;
  if (result._tag !== "Failure" || result.failure._tag !== "WorkspaceRestorationIncomplete")
    return expect.fail("Expected retained recovery evidence");
  const cause = result.failure.restorationCause;
  expect(cause).toBeInstanceOf(WorkspaceRestorationError);
  if (cause instanceof WorkspaceRestorationError) {
    expect(cause.step).toBe("foreign-change");
    expect(cause.retained).toEqual([retained]);
  }
  expect(result.failure.retained).toEqual([settled.path.relative(settled.root, retained)]);
  // The protected boundary's copied snapshot and the retained original.
  expect(
    result.failure.recovery.map(({ kind, originalPath, recoveryPath }) => ({
      kind,
      originalPath,
      recoveryPath: kind === "retired-entry" ? recoveryPath : undefined,
    })),
  ).toEqual([
    { kind: "snapshot", originalPath: settled.target, recoveryPath: undefined },
    { kind: "retired-entry", originalPath: settled.target, recoveryPath: settled.entry },
  ]);
  if (result.failure.snapshotDir !== undefined)
    yield* settled.fs.remove(result.failure.snapshotDir, { recursive: true });
});

describe("retirement cleanup", () => {
  it.effect.each([false, true])(
    "quarantine cleanup reads the renamed member and hashes only changed bytes: %s",
    (edit) =>
      Effect.gen(function* () {
        const original = "prior material",
          changed = "other material";
        const hashes = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (probe) => Effect.sync(() => probe.mockRestore()),
        );
        const matches = (bytes: unknown, raw: string) =>
          bytes instanceof Uint8Array && Buffer.from(bytes).equals(Buffer.from(raw));
        const count = (raw: string) =>
          hashes.mock.calls.filter(([bytes]) => matches(bytes, raw)).length;
        const reads: string[] = [];
        const result = yield* retireAndSettle(
          "retire",
          (host, target) =>
            host
              .makeDirectory(target)
              .pipe(Effect.andThen(host.writeFileString(target + "/body", original))),
          (held) =>
            edit
              ? held.fs.writeFileString(held.path.join(held.entry, "body"), changed)
              : Effect.void,
          (host, held) =>
            FileSystem.make({
              ...host,
              readFile: (file) =>
                host.readFile(file).pipe(
                  Effect.tap((bytes) =>
                    Effect.sync(() => {
                      if (file === held()?.entry + "/body")
                        reads.push(Buffer.from(bytes).toString());
                    }),
                  ),
                ),
            }),
        );
        expect(reads).toEqual([edit ? changed : original]);
        expect(count(original)).toBe(1);
        if (edit) {
          expect(count(changed)).toBe(1);
          yield* expectRetained(result, result.entry);
          expect(yield* result.fs.readFileString(result.path.join(result.entry, "body"))).toBe(
            changed,
          );
        } else {
          expect(result.result._tag).toBe("Success");
          expect(yield* result.fs.exists(result.store)).toBe(false);
        }
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("retains a retired file edited while cleanup lists the store", () =>
    Effect.gen(function* () {
      let armed = false;
      const settled = yield* retireAndSettle(
        "D",
        directoryWithFiles,
        () =>
          Effect.sync(() => {
            armed = true;
          }),
        (fs, retired) => ({
          ...fs,
          readDirectory: (directory, options) =>
            fs.readDirectory(directory, options).pipe(
              Effect.tap(() => {
                const current = retired();
                if (!armed || current === undefined || directory !== current.store)
                  return Effect.void;
                armed = false;
                return fs.writeFileString(`${current.entry}/f1`, "foreign edit");
              }),
            ),
        }),
      );
      expect(armed).toBe(false);
      yield* expectRetained(settled, settled.entry);
      expect(yield* settled.fs.readFileString(`${settled.entry}/f1`)).toBe("foreign edit");
      expect(yield* settled.fs.readFileString(`${settled.entry}/f2`)).toBe("f2");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});

/** A workspace root whose transactions run over a substituted filesystem. */
const raceWorkspace = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs
    .makeTempDirectoryScoped({ prefix: "axm-retirement-" })
    .pipe(Effect.flatMap(resolveNativeReferent));
  yield* fs.makeDirectory(path.join(root, ".axm"));
  const footprint = yield* makeFootprintRecorder;
  const transact = <A, E, R>(
    transactionFs: FileSystem.FileSystem,
    transition: Effect.Effect<A, E, R>,
  ) =>
    runWorkspaceTransaction({
      claimDefaultTargets: false,
      transition,
      validate: () => Effect.void,
    }).pipe(
      Effect.provide(
        WorkspaceTransactionScopeTest({
          workspaceDir: path.join(root, ".axm"),
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        }),
      ),
      Effect.provideService(FileSystem.FileSystem, transactionFs),
      Effect.provideService(FootprintRecorder, footprint),
      Effect.exit,
    );
  const stores = fs
    .readDirectory(root)
    .pipe(Effect.map((entries) => entries.filter((entry) => entry.startsWith(".axm-retired-"))));
  return { fs, path, root, transact, stores };
});

/** Runs `act` once, right after the protection copies `source` into its snapshot. */
const afterCopyOf = (
  fs: FileSystem.FileSystem,
  source: string,
  act: Effect.Effect<void, unknown>,
): FileSystem.FileSystem => {
  let armed = true;
  return {
    ...fs,
    copy: (from, to, options) =>
      fs.copy(from, to, options).pipe(
        Effect.tap(() => {
          if (!armed || from !== source) return Effect.void;
          armed = false;
          return act.pipe(Effect.orDie);
        }),
      ),
  };
};

const failureOf = <A, E>(exit: Exit.Exit<A, E>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.findErrorOption(exit.cause)) : undefined;

describe("retirement after a foreign change since protection", () => {
  it.effect.each([false, true])(
    "rechecks the retirement namespace after the original is copied, new workspace marker: %s",
    (insert) =>
      Effect.gen(function* () {
        const { fs, path, root, transact, stores } = yield* raceWorkspace;
        const directory = path.join(root, "parent"),
          target = path.join(directory, "owned");
        const marker = path.join(directory, "axm.json");
        yield* fs.makeDirectory(directory);
        yield* fs.writeFileString(target, "original");
        let copies = 0,
          quarantines = 0;
        const port = afterCopyOf(
          fs,
          target,
          Effect.gen(function* () {
            copies++;
            if (insert) yield* fs.writeFileString(marker, "new workspace");
          }),
        );
        const observing = {
          ...port,
          makeTempDirectory: (options?: Parameters<typeof fs.makeTempDirectory>[0]) =>
            fs.makeTempDirectory(options).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (options?.prefix === ".axm-retired-") quarantines++;
                }),
              ),
            ),
        };
        const result = yield* transact(observing, retireWorkspacePath(target).pipe(Effect.result));
        if (Exit.isFailure(result))
          return yield* Effect.die("Unexpected outer transaction failure");
        expect(copies).toBe(1);
        expect(quarantines).toBe(insert ? 0 : 1);
        expect(yield* stores).toEqual([]);
        if (insert) {
          expect(result.value._tag === "Failure" && result.value.failure.cause).toMatchObject({
            reason: "workspace-conflict",
          });
          expect(yield* fs.readFileString(target)).toBe("original");
          expect(yield* fs.readFileString(marker)).toBe("new workspace");
        } else {
          expect(result.value._tag).toBe("Success");
          expect(yield* fs.exists(target)).toBe(false);
        }
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses a previously absent target created after protection and preserves it", () =>
    Effect.gen(function* () {
      const { fs, path, root, transact } = yield* raceWorkspace;
      const target = path.join(root, "T");
      let failure: WorkspaceSnapshotError | undefined;
      const exit = yield* transact(
        fs,
        Effect.gen(function* () {
          yield* protectWorkspacePath(target);
          yield* fs.writeFileString(target, "foreign\n");
          failure = yield* retireWorkspacePath(target).pipe(Effect.flip);
          return yield* failure;
        }),
      );
      expect([failure?.step, failure?.cause]).toEqual(["inspect-target", "foreign-change"]);
      // Restoring the protected absence would discard the foreign file.
      expect(failureOf(exit)?._tag).toBe("WorkspaceRestorationIncomplete");
      expect(yield* fs.readFileString(target)).toBe("foreign\n");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "reselects the native retirement link after creating its quarantine and preserves a replacement",
    () =>
      Effect.gen(function* () {
        const { fs, path, root, transact } = yield* raceWorkspace;
        const directory = path.join(root, "native");
        const target = path.join(directory, "alias");
        yield* fs.makeDirectory(directory);
        yield* fs.writeFileString(path.join(root, "original"), "original");
        yield* fs.writeFileString(path.join(root, "foreign"), "foreign");
        yield* fs.symlink("../original", target);
        let created = false;
        const listings: boolean[] = [];
        const watching = FileSystem.make({
          ...fs,
          readDirectory: (file, options) =>
            fs.readDirectory(file, options).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === directory) listings.push(created);
                }),
              ),
            ),
          makeTempDirectory: (options) =>
            fs.makeTempDirectory(options).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (options?.prefix !== ".axm-retired-") return;
                  created = true;
                  yield* fs.remove(target);
                  yield* fs.symlink("../foreign", target);
                }),
              ),
            ),
        });
        const exit = yield* transact(watching, retireWorkspacePath(target));
        expect(Exit.isFailure(exit)).toBe(true);
        expect(created).toBe(true);
        expect(listings).toContain(false);
        expect(listings).toContain(true);
        expect(yield* fs.readLink(target)).toBe("../foreign");
        expect(yield* fs.readFileString(path.join(root, "foreign"))).toBe("foreign");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect(
    "quarantining a selected link refuses a same-spelling replacement after its original entry was admitted",
    () =>
      Effect.gen(function* () {
        const { fs, path, root, transact, stores } = yield* raceWorkspace;
        const target = path.join(root, "selected");
        const previous = path.join(root, "previous");
        const foreign = path.join(root, "foreign");
        yield* fs.writeFileString(foreign, "retain");
        yield* fs.symlink("foreign", target);
        const selection = yield* resolveObservedNativeEntry(target);
        const watching: FileSystem.FileSystem = {
          ...fs,
          makeTempDirectory: (options) =>
            fs
              .makeTempDirectory(options)
              .pipe(
                Effect.tap(() =>
                  options?.prefix === ".axm-retired-"
                    ? fs
                        .rename(target, previous)
                        .pipe(Effect.andThen(fs.symlink("foreign", target)))
                    : Effect.void,
                ),
              ),
        };
        const result = yield* transact(
          watching,
          retireWorkspacePath(selection).pipe(Effect.result),
        );
        if (Exit.isFailure(result)) return yield* Effect.failCause(result.cause);
        expect(result.value).toMatchObject({
          _tag: "Failure",
          failure: { step: "inspect-target", cause: "foreign-change" },
        });
        expect(yield* fs.readLink(target)).toBe("foreign");
        expect((yield* fs.lstat(target)).ino).not.toEqual((yield* fs.lstat(previous)).ino);
        expect(yield* fs.readFileString(foreign)).toBe("retain");
        expect(yield* stores).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each(["absent", "selected", "replaced"] as const)(
    "an optional removal settles the selected physical address and preserves a replacement: %s",
    (mode) =>
      Effect.gen(function* () {
        const { fs, path, root, transact, stores } = yield* raceWorkspace;
        const target = path.join(root, "package"),
          previous = target + ".previous";
        if (mode !== "absent") {
          yield* fs.makeDirectory(target);
          yield* fs.writeFileString(path.join(target, "owner"), "previous");
        }
        let replaced = false;
        const watching = FileSystem.make({
          ...fs,
          lstat: (file) =>
            fs.lstat(file).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (file !== target || mode !== "replaced" || replaced) return;
                  replaced = true;
                  yield* fs.rename(target, previous);
                  yield* fs.makeDirectory(target);
                  yield* fs.writeFileString(path.join(target, "owner"), "independent");
                }),
              ),
            ),
        });
        const result = yield* transact(
          watching,
          retireWorkspacePathIfPresent(target).pipe(Effect.result),
        );
        if (Exit.isFailure(result)) return yield* Effect.failCause(result.cause);
        if (mode === "replaced") {
          expect(result.value).toMatchObject({
            _tag: "Failure",
            failure: { cause: "selected-entry-replaced" },
          });
          expect(yield* fs.readFileString(path.join(target, "owner"))).toBe("independent");
          expect(yield* fs.readFileString(path.join(previous, "owner"))).toBe("previous");
        } else {
          expect(result.value).toMatchObject({ _tag: "Success", success: target });
          expect(yield* fs.exists(target)).toBe(false);
        }
        expect(yield* stores).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each(["unchanged", "replaced", "large"] as const)(
    "the quarantine rechecks the actual file and shares its preimage hash for %s bytes",
    (condition) =>
      Effect.gen(function* () {
        const { fs, path, root, transact } = yield* raceWorkspace;
        const directory = path.join(root, "retiring");
        const file = path.join(directory, "body");
        const before =
          condition === "large" ? "s".repeat(getDefaultHighWaterMark(false) + 1) : "selected";
        const after = "replaced";
        yield* fs.makeDirectory(directory);
        yield* fs.writeFileString(file, before);
        let prepared = false;
        const reads: Array<readonly [boolean, string]> = [];
        const selected = FileSystem.make({
          ...fs,
          readFile: (target) =>
            fs.readFile(target).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (target === file) reads.push([prepared, Buffer.from(bytes).toString("utf8")]);
                }),
              ),
            ),
          makeTempDirectory: (options) =>
            fs.makeTempDirectory(options).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (options?.prefix !== ".axm-retired-") return;
                  prepared = true;
                  if (condition === "replaced") {
                    yield* fs.writeFileString(file + ".incoming", after);
                    yield* fs.rename(file + ".incoming", file);
                  }
                }),
              ),
            ),
        });
        const hashes = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (probe) => Effect.sync(() => probe.mockRestore()),
        );
        const matches = (input: unknown, raw: string) =>
          input instanceof Uint8Array && Buffer.from(input).equals(Buffer.from(raw));
        const digests = (raw: string) =>
          hashes.mock.calls.filter(([input]) => matches(input, raw)).length;
        const exit = yield* transact(
          selected,
          Effect.gen(function* () {
            const retirement = yield* retireWorkspacePath(directory).pipe(Effect.result);
            const final = condition === "replaced" ? after : before;
            expect(reads).toEqual([
              [false, before],
              [true, final],
            ]);
            expect(digests(before)).toBe(condition === "large" ? 2 : 1);
            if (condition === "replaced") {
              expect(retirement._tag).toBe("Failure");
              if (retirement._tag === "Failure")
                expect(retirement.failure.cause).toBe("foreign-change");
              expect(digests(after)).toBe(1);
              expect(yield* fs.readFileString(file)).toBe(after);
            } else {
              expect(retirement._tag).toBe("Success");
              expect(yield* fs.exists(file)).toBe(false);
            }
          }),
        );
        if (Exit.isFailure(exit)) return yield* Effect.failCause(exit.cause);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses a same-kind edit before the rename", () =>
    Effect.gen(function* () {
      const { fs, path, root, transact, stores } = yield* raceWorkspace;
      const target = path.join(root, "D");
      yield* directoryWithFiles(fs, target);
      const editing = afterCopyOf(
        fs,
        target,
        fs.writeFileString(path.join(target, "f1"), "foreign"),
      );
      let failure: WorkspaceSnapshotError | undefined;
      yield* transact(
        editing,
        Effect.gen(function* () {
          failure = yield* retireWorkspacePath(target).pipe(Effect.flip);
        }),
      );
      expect([failure?.step, failure?.cause]).toEqual(["inspect-target", "foreign-change"]);
      expect(yield* stores).toEqual([]);
      expect(yield* fs.readFileString(path.join(target, "f1"))).toBe("foreign");
      expect(yield* fs.readFileString(path.join(target, "f2"))).toBe("f2");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses a descendant retirement beside a swapped intermediate directory", () =>
    Effect.gen(function* () {
      const { fs, path, root, transact } = yield* raceWorkspace;
      const owner = path.join(root, "D");
      const parent = path.join(owner, "sub");
      const entry = path.join(parent, "x");
      yield* fs.makeDirectory(parent, { recursive: true });
      yield* fs.writeFileString(entry, "x");
      let failure: WorkspaceSnapshotError | undefined;
      yield* transact(
        fs,
        Effect.gen(function* () {
          yield* protectWorkspacePath(owner);
          yield* fs.rename(parent, path.join(root, "old-sub"));
          yield* fs.makeDirectory(parent);
          yield* fs.writeFileString(entry, "foreign");
          failure = yield* retireWorkspacePath(entry).pipe(Effect.flip);
        }),
      );
      expect([failure?.step, failure?.cause]).toEqual(["inspect-target", "foreign-change"]);
      expect(yield* fs.readFileString(entry)).toBe("foreign");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});

describe("protection after the workspace root is replaced", () => {
  it.effect("refuses a protection after an ordinary root is replaced", () =>
    Effect.gen(function* () {
      const { fs, path, root, transact } = yield* raceWorkspace;
      const first = path.join(root, "first.txt");
      const second = path.join(root, "second.txt");
      const moved = `${root}.moved`;
      yield* fs.writeFileString(first, "first\n");
      let refusal: unknown;
      yield* transact(
        fs,
        Effect.gen(function* () {
          yield* protectWorkspacePath(first);
          yield* fs.rename(root, moved);
          yield* fs.makeDirectory(root);
          refusal = yield* protectWorkspacePath(second).pipe(Effect.flip);
          yield* fs.remove(root, { recursive: true });
          yield* fs.rename(moved, root);
        }),
      );
      expect(refusal).toBeInstanceOf(WorkspaceSnapshotError);
      if (refusal instanceof WorkspaceSnapshotError) {
        expect(refusal.step).toBe("inspect-target");
        expect(refusal.cause).toMatchObject({ cause: "native-root-changed" });
      }
      expect(yield* fs.readFileString(first)).toBe("first\n");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});
