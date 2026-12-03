/**
 * Retirement cleanup at settlement: a retired original is discarded only when
 * its quarantine store and the retained entry still match what retirement
 * recorded. Retirement itself refuses an entry that changed after its
 * protection, whichever observation detects it. Real temporary directories
 * supply the identities compared.
 */
import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { resolveNativeReferent } from "../locations/index.js";
import { CanonicalNativePathLive } from "../locations/live.js";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceRestorationError, WorkspaceSnapshotError } from "./errors.js";
import {
  FootprintRecorder,
  makeFootprintRecorder,
  protectWorkspacePath,
  retireWorkspacePath,
  runWorkspaceTransaction,
} from "./index.js";
import { WorkspaceTransactionScopeTest } from "./testing.js";

const platform = Layer.merge(NativePlatformTest, CanonicalNativePathLive);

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
  it.effect("refuses a previously absent target created after protection and preserves it", () =>
    Effect.gen(function* () {
      const { fs, path, root, transact } = yield* raceWorkspace;
      const target = path.join(root, "T");
      let armed = true;
      const creating: FileSystem.FileSystem = {
        ...fs,
        exists: (file) =>
          fs.exists(file).pipe(
            Effect.tap((present) => {
              if (!armed || present || file !== target) return Effect.void;
              armed = false;
              return fs.writeFileString(target, "foreign\n").pipe(Effect.orDie);
            }),
          ),
      };
      let failure: WorkspaceSnapshotError | undefined;
      const exit = yield* transact(
        creating,
        Effect.gen(function* () {
          failure = yield* retireWorkspacePath(target).pipe(Effect.flip);
          return yield* failure;
        }),
      );
      expect(armed).toBe(false);
      expect([failure?.step, failure?.cause]).toEqual(["inspect-target", "foreign-change"]);
      // Restoring the protected absence would discard the foreign file.
      expect(failureOf(exit)?._tag).toBe("WorkspaceRestorationIncomplete");
      expect(yield* fs.readFileString(target)).toBe("foreign\n");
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
