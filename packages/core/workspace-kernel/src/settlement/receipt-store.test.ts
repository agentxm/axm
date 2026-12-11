import { expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import { runWorkspaceTransaction, WorkspaceTransactionScopeTest } from "./testing.js";
import {
  NativePlatformTest,
  NativeReadableFileVersionsTest,
  recordingReceipt,
} from "../locations/testing.js";
import {
  withTransactionObservations,
  captureContainerIdentity,
  admitNativeMutationWithin,
  NativeEntryRemoval,
  readContainerReceipts,
  resolveObservedNativeEntry,
  updateContainerReceipts,
} from "../locations/index.js";
import { makeWorkspaceFileWriteLocks } from "./file-write-locks.js";
import { WorkspaceRestorationIncomplete } from "./errors.js";
import { makeReceiptStoreMutation } from "./receipt-store.js";
import { retireWorkspacePath } from "./retirement.js";
import { selectedWorkspaceNativeRoots } from "./scope.js";

it.effect.each(["unchanged", "replaced"] as const)(
  "a receipt patch checks its already-journaled store after selecting the original bytes: %s",
  (state) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const workspaceDir = path.join(root, ".axm");
      const file = path.join(workspaceDir, "projection-containers.json");
      const replacement = path.join(root, "competing-store.json");
      const original = '{"version":1,"entries":[],"createdDirectories":[]} ';
      const foreign = original.trimEnd() + "\n";
      yield* fs.makeDirectory(workspaceDir);
      yield* fs.writeFileString(file, original);
      yield* fs.writeFileString(replacement, foreign);
      const identity = yield* captureContainerIdentity({ nativeRoot: root, target: workspaceDir });
      const writer = makeReceiptStoreMutation({
        fs,
        path,
        removal: yield* NativeEntryRemoval,
        locks: (yield* makeWorkspaceFileWriteLocks).service,
        workspaceRoots: { ownerRoot: root, roots: [root] },
        authorize: (target) => admitNativeMutationWithin(root, target),
        mapFailure: (_, cause) => cause,
      });
      const result = yield* runWorkspaceTransaction({
        claimDefaultTargets: false,
        targets: [file],
        transition: updateContainerReceipts(
          workspaceDir,
          recordingReceipt({ unit: "install", kind: "created-directory", identity }),
          {
            ...writer,
            write: (target, contents, prior) =>
              Effect.gen(function* () {
                expect(target).toBe(file);
                expect(prior.text).toEqual(Option.some(original));
                if (state === "replaced") yield* fs.rename(replacement, target);
                yield* writer.write(target, contents, prior);
              }),
          },
        ),
        validate: () => Effect.void,
      }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir,
            settingsPath: path.join(root, "axm.json"),
            lockPath: path.join(root, "axm.lock"),
          }).pipe(Layer.provideMerge(NativeReadableFileVersionsTest)),
        ),
        Effect.result,
      );
      if (state === "replaced") {
        if (
          result._tag !== "Failure" ||
          !(result.failure instanceof WorkspaceRestorationIncomplete)
        )
          return expect.fail("Expected the transaction to preserve the competing receipt store");
        const { snapshotDir, transitionCause, restorationCause } = result.failure;
        if (snapshotDir !== undefined)
          yield* Effect.addFinalizer(() =>
            fs.remove(snapshotDir, { recursive: true }).pipe(Effect.orDie),
          );
        expect(Option.getOrUndefined(Cause.findErrorOption(transitionCause))).toMatchObject({
          target: file,
          step: "inspect-target",
          cause: "foreign-change",
        });
        expect(restorationCause).toMatchObject({ target: file, step: "foreign-change" });
        expect(yield* fs.readFileString(file)).toBe(foreign);
      } else {
        expect(result._tag).toBe("Success");
        expect(
          (yield* readContainerReceipts(workspaceDir)).entries.map((entry) => entry.unit),
        ).toEqual(["install"]);
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each([
  "existing",
  "missing",
  "verified parent",
  "verified parent moved before publication",
  "moved before publication",
  "existing store moved after its locked read",
] as const)(
  "the receipt writer creates only the admitted parent and refuses a later disappearance: %s",
  (mode) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const workspace = path.join(root, ".axm");
      if (mode !== "missing") yield* host.makeDirectory(workspace);
      const subject = path.join(root, "intent.json");
      yield* host.writeFileString(subject, "{}");
      const target = path.join(workspace, "projection-containers.json");
      const created: boolean[] = [];
      const inherited =
        mode === "verified parent" || mode === "verified parent moved before publication"
          ? [yield* captureContainerIdentity({ nativeRoot: root, target: workspace })]
          : [];
      let askedForInherited = false;
      let parentProbes = 0;
      const fs: FileSystem.FileSystem = {
        ...host,
        exists: (name) =>
          Effect.suspend(() => {
            if (askedForInherited && name === workspace) parentProbes++;
            return host.exists(name);
          }),
        makeDirectory: (name, options) =>
          Effect.suspend(() => {
            if (name === workspace) created.push(options?.recursive === true);
            return host.makeDirectory(name, options);
          }),
      };
      const store = makeReceiptStoreMutation({
        fs,
        path,
        removal: yield* NativeEntryRemoval,
        locks: (yield* makeWorkspaceFileWriteLocks).service,
        authorize: (name) =>
          resolveObservedNativeEntry(name).pipe(
            Effect.tap(() =>
              name === target &&
              (mode === "moved before publication" ||
                mode === "verified parent moved before publication")
                ? host.rename(workspace, workspace + "-moved")
                : Effect.void,
            ),
          ),
        mapFailure: (name, cause) => ({ name, cause }),
      });
      const mutation = {
        ...store,
        inheritedDirectories: Effect.sync(() => {
          askedForInherited = true;
          return inherited;
        }),
      };
      const receipt = {
        unit: "intent",
        kind: "inserted-key" as const,
        identity: yield* captureContainerIdentity({ nativeRoot: root, target: subject }),
      };
      if (mode === "existing store moved after its locked read") {
        yield* updateContainerReceipts(
          workspace,
          recordingReceipt({ ...receipt, unit: "first" }),
          mutation,
        );
      }
      const outcome = yield* updateContainerReceipts(
        workspace,
        recordingReceipt(receipt),
        mode === "existing store moved after its locked read"
          ? {
              ...mutation,
              inheritedDirectories: host.rename(workspace, workspace + "-moved").pipe(
                Effect.as([]),
                Effect.mapError((cause) => ({ name: workspace, cause })),
              ),
            }
          : mutation,
      ).pipe(Effect.provideService(FileSystem.FileSystem, fs), Effect.result);
      if (inherited.length > 0) expect(parentProbes).toBe(0);
      expect(created).toEqual(mode === "missing" ? [false] : []);
      if (mode === "existing store moved after its locked read") {
        expect(outcome._tag).toBe("Failure");
        expect(yield* host.exists(workspace)).toBe(false);
        expect(
          (yield* readContainerReceipts(workspace + "-moved")).entries.map((entry) => entry.unit),
        ).toEqual(["first"]);
      } else if (
        mode === "moved before publication" ||
        mode === "verified parent moved before publication"
      ) {
        expect(outcome._tag).toBe("Failure");
        expect(yield* host.exists(workspace)).toBe(false);
        expect(yield* host.readDirectory(workspace + "-moved")).toEqual([]);
      } else {
        expect(outcome._tag).toBe("Success");
        expect((yield* readContainerReceipts(workspace)).entries).toEqual([receipt]);
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each([
  "unchanged",
  "replaced before admission",
  "moved under a new root",
  "foreign marker",
  "late marker",
  "late replacement",
  "late sibling replacement",
  "marker during directory check",
] as const)(
  "a receipt writer refuses foreign workspaces and retires only the original directories: %s",
  (mode) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem,
        path = yield* Path.Path;
      const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const root = path.join(temp, "workspace"),
        parent = path.join(root, ".axm"),
        scratch = path.join(parent, "tmp");
      const subject = path.join(root, "subject"),
        marker = path.join(parent, "axm.json");
      yield* fs.makeDirectory(scratch, { recursive: true });
      yield* fs.writeFileString(subject, "selected");
      const directory = (target: string) => captureContainerIdentity({ target, nativeRoot: root });
      const inherited = [yield* directory(parent), yield* directory(scratch)];
      const receipt = {
        unit: "intent",
        kind: "inserted-key" as const,
        identity: yield* directory(subject),
      };
      const replace = fs
        .rename(parent, parent + "-before")
        .pipe(
          Effect.andThen(fs.makeDirectory(scratch, { recursive: true })),
          Effect.andThen(fs.writeFileString(path.join(parent, "other"), "untouched")),
        );
      let publishing = true;
      let armed = false;
      let changed = false;
      const port: FileSystem.FileSystem = {
        ...fs,
        lstat: (target) =>
          Effect.gen(function* () {
            if (
              mode === "marker during directory check" &&
              armed &&
              !changed &&
              target === scratch
            ) {
              changed = true;
              yield* fs.writeFileString(marker, "other owner");
            }
            return yield* fs.lstat(target);
          }),
      };
      const writer = makeReceiptStoreMutation({
        fs: port,
        path,
        removal: yield* NativeEntryRemoval,
        locks: (yield* makeWorkspaceFileWriteLocks.pipe(
          Effect.provideService(FileSystem.FileSystem, port),
        )).service,
        authorize: (target) =>
          Effect.gen(function* () {
            if (publishing && mode === "late marker")
              yield* fs.writeFileString(marker, "other owner");
            if (publishing && mode === "late replacement") yield* replace;
            if (publishing && mode === "late sibling replacement") {
              yield* fs.rename(scratch, scratch + "-before");
              yield* fs.makeDirectory(scratch);
            }
            return yield* admitNativeMutationWithin(root, target, "entry", root);
          }),
        mapFailure: (target, cause) => ({ target, cause }),
      });
      const update = updateContainerReceipts(parent, recordingReceipt(receipt), {
        ...writer,
        inheritedDirectories: Effect.gen(function* () {
          if (mode === "replaced before admission") yield* replace;
          if (mode === "moved under a new root") {
            yield* fs.rename(root, root + "-before");
            yield* fs.makeDirectory(root);
            yield* fs.rename(path.join(root + "-before", ".axm"), parent);
          }
          if (mode === "foreign marker") yield* fs.writeFileString(marker, "other owner");
          armed = true;
          return inherited;
        }).pipe(Effect.mapError((cause) => ({ target: parent, cause }))),
      });
      const result = yield* withTransactionObservations({}, update).pipe(
        Effect.provide(NativeReadableFileVersionsTest),
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.result,
      );
      publishing = false;
      if (mode === "marker during directory check") expect(changed).toBe(true);
      const storePath = path.join(parent, "projection-containers.json");
      if (
        mode === "foreign marker" ||
        mode === "late marker" ||
        mode === "marker during directory check"
      ) {
        expect(result._tag).toBe("Failure");
        expect(yield* fs.exists(storePath)).toBe(false);
        expect(yield* fs.readFileString(marker)).toBe("other owner");
        return;
      }
      expect(result._tag).toBe("Success");
      const persisted = yield* readContainerReceipts(parent);
      expect(persisted.entries).toEqual([receipt]);
      if (mode === "unchanged") expect(persisted.createdDirectories).toEqual(inherited);
      if (mode === "replaced before admission" || mode === "moved under a new root")
        expect(persisted.createdDirectories).toEqual([]);
      const before = yield* fs.lstat(scratch);
      // Independent later removal consumes the serialized ownership history.
      yield* withTransactionObservations(
        {},
        updateContainerReceipts(parent, () => [], writer),
      ).pipe(
        Effect.provide(NativeReadableFileVersionsTest),
        Effect.provideService(FileSystem.FileSystem, port),
      );
      expect(yield* fs.exists(storePath)).toBe(false);
      if (mode === "unchanged") {
        expect(yield* fs.exists(parent)).toBe(false);
        return;
      }
      expect((yield* fs.lstat(scratch)).ino).toEqual(before.ino);
      expect(yield* fs.readDirectory(scratch)).toEqual([]);
      if (mode === "replaced before admission" || mode === "late replacement")
        expect(yield* fs.readFileString(path.join(parent, "other"))).toBe("untouched");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["ordinary", "redirected parent"] as const)(
  "the receipt store uses its selected publication path and admits the actual journal target: %s",
  (mode) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temp = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const root = path.join(temp, "workspace");
      const runtime = path.join(root, ".axm");
      const outside = path.join(temp, "other");
      const target = path.join(runtime, "projection-containers.json");
      yield* host.makeDirectory(runtime, { recursive: true });
      yield* host.makeDirectory(outside);
      yield* host.writeFileString(
        path.join(outside, "projection-containers.json"),
        "foreign store",
      );
      let observed = false;
      const admissions: string[] = [];
      const port: FileSystem.FileSystem = {
        ...host,
        lstat: (file) =>
          Effect.gen(function* () {
            if (observed && file === target) {
              const span = yield* Effect.option(Effect.currentSpan);
              if (
                Option.isSome(span) &&
                ["axm.native.select-claim", "axm.native.admit-claim"].includes(span.value.name)
              )
                admissions.push(span.value.name);
            }
            return yield* host.lstat(file);
          }),
      };
      const run = Effect.gen(function* () {
        const receipt = {
          unit: "intent",
          kind: "inserted-key" as const,
          identity: yield* captureContainerIdentity({ nativeRoot: root, target: root }),
        };
        const mutation = makeReceiptStoreMutation({
          fs: port,
          path,
          removal: yield* NativeEntryRemoval,
          locks: (yield* makeWorkspaceFileWriteLocks).service,
          authorize: (file) =>
            admitNativeMutationWithin(root, file).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (file !== target) return;
                  observed = true;
                  if (mode === "redirected parent") {
                    yield* host.rename(runtime, runtime + "-original");
                    yield* host.symlink(outside, runtime);
                  }
                }),
              ),
            ),
          mapFailure: (file, cause) => ({ file, cause }),
        });
        return yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: updateContainerReceipts(runtime, recordingReceipt(receipt), mutation),
          validate: () => Effect.void,
        });
      });
      const result = yield* run.pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir: runtime,
            settingsPath: path.join(root, "axm.json"),
            lockPath: path.join(root, "axm.lock"),
          }),
        ),
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.result,
      );
      expect(observed).toBe(true);
      expect(admissions).toEqual(["axm.native.admit-claim"]);
      expect(yield* host.readFileString(path.join(outside, "projection-containers.json"))).toBe(
        "foreign store",
      );
      if (mode === "redirected parent") {
        expect(result._tag).toBe("Failure");
        expect(
          yield* host.exists(path.join(runtime + "-original", "projection-containers.json")),
        ).toBe(false);
      } else {
        expect(result._tag).toBe("Success");
        expect((yield* readContainerReceipts(runtime)).entries.map((entry) => entry.unit)).toEqual([
          "intent",
        ]);
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["missing", "replaced", "linked"] as const)(
  "the receipt reader checks the live leaf after its native file grant: %s",
  (mode) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const runtime = path.join(root, ".axm");
      const target = path.join(runtime, "projection-containers.json");
      const source = path.join(root, "subject");
      const changed = path.join(root, "foreign.json");
      yield* fs.makeDirectory(runtime);
      yield* fs.writeFileString(source, "source");
      const identity = yield* captureContainerIdentity({ nativeRoot: root, target: source });
      const text = (unit: string) =>
        JSON.stringify({
          version: 1,
          entries: [{ unit, kind: "inserted-key", identity }],
          createdDirectories: [],
        });
      if (mode !== "missing") yield* fs.writeFileString(target, text("previous"));
      yield* fs.writeFileString(changed, text("current"));
      const locks = (yield* makeWorkspaceFileWriteLocks).service;
      const removal = yield* NativeEntryRemoval;
      const selected: string[] = [];
      const read: string[] = [];
      const store = makeReceiptStoreMutation({
        fs,
        path,
        removal,
        locks: {
          withLock: (file, body) =>
            locks.withLock(file, (grant) =>
              Effect.gen(function* () {
                if (grant === undefined)
                  return yield* Effect.die("expected an admitted native target");
                selected.push(grant.address.kind);
                if (mode === "linked") {
                  yield* fs.rename(file, file + ".previous").pipe(Effect.orDie);
                  yield* fs.symlink(changed, file).pipe(Effect.orDie);
                } else yield* fs.rename(changed, file).pipe(Effect.orDie);
                return yield* typeof body === "function" ? body(grant) : body;
              }),
            ),
        },
        authorize: (file) => admitNativeMutationWithin(root, file),
        mapFailure: (file, cause) => ({ file, cause }),
      });
      const result = yield* runWorkspaceTransaction({
        claimDefaultTargets: false,
        transition: updateContainerReceipts(
          runtime,
          (rows) => {
            read.push(...rows.map((row) => row.unit));
            return rows;
          },
          store,
        ).pipe(Effect.result),
        validate: () => Effect.void,
      }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir: runtime,
            settingsPath: path.join(root, "axm.json"),
            lockPath: path.join(root, "axm.lock"),
          }),
        ),
      );
      expect(selected).toEqual([mode === "missing" ? "absent" : "file"]);
      if (mode === "linked") {
        expect(result).toMatchObject({
          _tag: "Failure",
          failure: { cause: "receipt-file-not-ordinary" },
        });
        expect(read).toEqual([]);
        expect(yield* fs.readLink(target)).toBe(changed);
      } else {
        expect(result._tag).toBe("Success");
        expect(read).toEqual(["current"]);
      }
      expect(yield* fs.readFileString(target)).toBe(text("current"));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

for (const transactional of [false, true]) {
  it.effect.each(["unchanged", "replaced store", "replaced directory", "after admission"] as const)(
    `receipt retirement preserves the selected entries with transaction ${transactional}: %s`,
    (mode) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const runtime = path.join(root, ".axm");
        const file = path.join(runtime, "projection-containers.json");
        const owned = path.join(root, "owned");
        yield* fs.makeDirectory(runtime);
        yield* fs.makeDirectory(owned);
        const identity = yield* captureContainerIdentity({ nativeRoot: root, target: owned });
        const raw = JSON.stringify({
          version: 1,
          entries: [{ unit: "selected", kind: "created-directory", identity }],
          createdDirectories: [identity],
        });
        yield* fs.writeFileString(file, raw);
        const replaceWithDirectory = (target: string) =>
          fs.rename(target, target + "-original").pipe(Effect.andThen(fs.makeDirectory(target)));
        const opened: string[] = [];
        const mutation = makeReceiptStoreMutation({
          fs,
          path,
          locks: (yield* makeWorkspaceFileWriteLocks).service,
          removal: yield* NativeEntryRemoval,
          mapFailure: (target, cause) => ({ target, cause }),
          authorize: (target) =>
            Effect.gen(function* () {
              opened.push(target);
              if (
                (mode === "replaced store" && target === file) ||
                (mode === "replaced directory" && target === owned)
              )
                yield* replaceWithDirectory(target);
              const admitted = yield* admitNativeMutationWithin(root, target, "entry", root);
              if (mode === "after admission" && target === owned)
                yield* replaceWithDirectory(target);
              return admitted;
            }),
        });
        const withdraw = updateContainerReceipts(runtime, () => [], mutation);
        const result = yield* (
          transactional
            ? runWorkspaceTransaction({
                claimDefaultTargets: false,
                transition: withdraw,
                validate: () => Effect.void,
              }).pipe(
                Effect.provide(
                  WorkspaceTransactionScopeTest({
                    workspaceDir: runtime,
                    settingsPath: path.join(root, "axm.json"),
                    lockPath: path.join(root, "axm.lock"),
                  }),
                ),
              )
            : withdraw
        ).pipe(Effect.result);
        expect(opened).toEqual(mode === "replaced store" ? [file] : [file, owned]);
        expect(result._tag).toBe(mode === "unchanged" ? "Success" : "Failure");
        if (mode === "replaced store") {
          expect((yield* fs.lstat(file)).type).toBe("Directory");
          expect(yield* fs.readFileString(file + "-original")).toBe(raw);
        } else if (mode === "unchanged") {
          expect(yield* fs.exists(file)).toBe(false);
          expect(yield* fs.exists(owned)).toBe(false);
        } else {
          expect((yield* fs.lstat(owned)).type).toBe("Directory");
          expect((yield* fs.lstat(owned + "-original")).type).toBe("Directory");
          if (transactional) expect(yield* fs.readFileString(file)).toBe(raw);
        }
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
}

it.effect.each(["same entry", "other port", "other entry"] as const)(
  "receipt retirement rechecks its selected entry after the native claim: %s",
  (mode) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const runtime = path.join(root, ".axm");
      const target = path.join(runtime, "projection-containers.json");
      yield* host.makeDirectory(runtime);
      yield* host.writeFileString(target, "selected");
      const other = path.join(runtime, "neighbor");
      yield* host.writeFileString(other, "keep");
      const calls: string[] = [];
      const port: FileSystem.FileSystem = {
        ...host,
        lstat: (file) =>
          Effect.gen(function* () {
            if (file === target) {
              const span = yield* Effect.option(Effect.currentSpan);
              if (
                Option.isSome(span) &&
                ["axm.native.select-claim", "axm.native.admit-claim"].includes(span.value.name)
              )
                calls.push(span.value.name);
            }
            return yield* host.lstat(file);
          }),
      };
      yield* Effect.gen(function* () {
        const selected = yield* admitNativeMutationWithin(root, target, "entry");
        const proposal =
          mode === "other entry"
            ? yield* admitNativeMutationWithin(root, other, "entry")
            : selected;
        yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: retireWorkspacePath(selected, {
            emptyOnly: false,
            selected: { fs: mode === "other port" ? host : port, path, address: proposal.address },
          }),
          validate: () => Effect.void,
        });
      }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir: runtime,
            settingsPath: path.join(root, "axm.json"),
            lockPath: path.join(root, "axm.lock"),
          }),
        ),
        Effect.provideService(FileSystem.FileSystem, port),
      );
      expect(calls).toEqual(
        mode === "same entry"
          ? ["axm.native.admit-claim"]
          : ["axm.native.select-claim", "axm.native.admit-claim"],
      );
      expect(yield* host.exists(target)).toBe(false);
      expect(yield* host.readFileString(other)).toBe("keep");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["owned", "independent roots", "new workspace marker"] as const)(
  "the active journal protects a receipt for its own root selection: %s",
  (mode) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const runtime = path.join(root, ".axm");
      const target = path.join(runtime, "projection-containers.json");
      const marker = path.join(runtime, "axm.json");
      yield* fs.makeDirectory(runtime);
      let directSelections = 0;
      const run = Effect.gen(function* () {
        const writer = makeReceiptStoreMutation({
          fs,
          path,
          removal: yield* NativeEntryRemoval,
          locks: (yield* makeWorkspaceFileWriteLocks).service,
          workspaceRoots: {
            ownerRoot: root,
            roots: [root],
            witnesses: Effect.gen(function* () {
              const roots = yield* selectedWorkspaceNativeRoots(runtime, [root], fs, path);
              if (!roots) return yield* Effect.die("Expected the fixture's active root selection");
              if (mode === "new workspace marker") yield* fs.writeFileString(marker, "foreign");
              return mode === "independent roots" ? [...roots] : roots;
            }),
          },
          authorize: (file) =>
            Effect.gen(function* () {
              directSelections++;
              if (mode === "independent roots") return yield* Effect.fail("narrower writer policy");
              return yield* admitNativeMutationWithin(root, file);
            }),
          mapFailure: (_, cause) => cause,
        });
        return yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: writer.withLock(
            target,
            writer.write(target, "new receipt", { text: Option.none() }),
          ),
          validate: () => Effect.void,
        });
      });
      const result = yield* run.pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir: runtime,
            settingsPath: path.join(root, "axm.json"),
            lockPath: path.join(root, "axm.lock"),
          }),
        ),
        Effect.result,
      );
      expect(result._tag).toBe(mode === "owned" ? "Success" : "Failure");
      expect(directSelections).toBe(mode === "independent roots" ? 1 : 0);
      if (mode === "owned") expect(yield* fs.readFileString(target)).toBe("new receipt");
      else expect(yield* fs.exists(target)).toBe(false);
      if (mode === "new workspace marker") expect(yield* fs.readFileString(marker)).toBe("foreign");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
