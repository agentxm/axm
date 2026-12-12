/** Live closures own independent rollback copies of the selected documents. */
import { Hash } from "node:crypto";
import { writeFileAtomic } from "@agentxm/host-primitives";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { vi } from "vitest";
import {
  admittedFileContent,
  applyStructuralInverse,
  deriveStructuralInverse,
  captureContainerIdentity,
  updateContainerReceipts,
  readNativeTextUnderWriteLock,
  readSelectedFileText,
  ReadableFileVersions,
  withTransactionObservations,
} from "../locations/index.js";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../locations/testing.js";
import { makeWorkspaceFileWriteLocks } from "./file-write-locks.js";
import { protectWorkspacePath } from "./context.js";
import { recordFilePublication, recordFootprint } from "./footprint-recorder.js";
import { runWorkspaceTransaction, WorkspaceTransactionScopeTest } from "./testing.js";
import {
  pendingClosureRestorations,
  rollbackWorkspaceClosure,
  settleWorkspaceClosure,
  withWorkspaceClosure,
} from "./transaction.js";

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
  const settingsPath = path.join(root, "axm.json");
  const paths = {
    workspaceDir: path.join(root, ".axm"),
    settingsPath,
    lockPath: path.join(root, "axm.lock"),
  };
  const original = '{"owner":"@one"}\n';
  const foreign = '{"owner":"@two"}\n';
  yield* fs.writeFileString(settingsPath, original);
  yield* fs.chmod(settingsPath, 0o640);
  return { fs, path, paths, settingsPath, original, foreign };
});

it.effect.each(["in place", "by rename"] as const)(
  "only settled document copies can be reused and a same-length edit %s is recaptured",
  (edit) =>
    Effect.gen(function* () {
      const { fs, paths, settingsPath, original, foreign } = yield* fixture;
      const bytes: string[] = [];
      const backups: string[] = [];
      const sources: string[] = [];
      const port = FileSystem.make({
        ...fs,
        readFile: (file) =>
          fs.readFile(file).pipe(
            Effect.tap((data) =>
              Effect.sync(() => {
                if (file === settingsPath) bytes.push(new TextDecoder().decode(data));
              }),
            ),
          ),
        copy: (from, to, options) =>
          fs.copy(from, to, options).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (to.endsWith(".snap")) {
                  sources.push(from);
                  backups.push(to);
                }
              }),
            ),
          ),
      });
      const hashes = vi.spyOn(Hash.prototype, "update");
      const matches = (data: unknown, value: string) =>
        data instanceof Uint8Array && Buffer.from(data).equals(Buffer.from(value));
      const digests = (value: string) =>
        hashes.mock.calls.filter(([data]) => matches(data, value)).length;
      try {
        const claim = (id: string) => withWorkspaceClosure(id)(protectWorkspacePath(settingsPath));
        yield* withTransactionObservations(
          paths,
          runWorkspaceTransaction({
            claimDefaultTargets: false,
            transition: Effect.gen(function* () {
              const versions = yield* ReadableFileVersions;
              const supported =
                (yield* versions?.version(settingsPath) ?? Effect.succeed(undefined)) !== undefined;
              yield* claim("first");
              const shared = yield* admittedFileContent(port, settingsPath);
              if (Option.isSome(shared)) shared.value.copyBytes().fill(0);
              yield* claim("second");
              expect(bytes).toEqual(supported ? [original] : [original, original]);
              expect(digests(original)).toBe(supported ? 1 : 2);
              if (supported) {
                expect(new Set(backups).size).toBe(2);
                for (const backup of backups) {
                  expect(yield* fs.readFileString(backup)).toBe(original);
                  expect((yield* fs.stat(backup)).mode & 0o777).toBe(0o640);
                }
              }
              yield* settleWorkspaceClosure("first");
              yield* settleWorkspaceClosure("second");
              yield* claim("settled-copy");
              expect(backups).toHaveLength(supported ? 2 : 3);
              yield* settleWorkspaceClosure("settled-copy");
              if (supported) {
                const settledBackup = backups.at(-1) ?? "";
                const originalInfo = yield* fs.stat(settledBackup);
                yield* fs.writeFileString(settledBackup, foreign);
                if (Option.isSome(originalInfo.mtime))
                  yield* fs.utimes(
                    settledBackup,
                    originalInfo.mtime.value,
                    originalInfo.mtime.value,
                  );
                yield* claim("changed-backup");
                expect(sources.at(-1)).toBe(settingsPath);
                expect(yield* fs.readFileString(backups.at(-1) ?? "")).toBe(original);
                expect(bytes).toEqual([original]);
                expect(digests(original)).toBe(1);
                yield* settleWorkspaceClosure("changed-backup");
              }

              const previous = yield* fs.stat(settingsPath);
              const destination =
                edit === "in place" ? settingsPath : settingsPath + ".replacement";
              yield* fs.writeFileString(destination, foreign);
              if (Option.isSome(previous.mtime))
                yield* fs.utimes(destination, previous.mtime.value, previous.mtime.value);
              if (destination !== settingsPath) yield* fs.rename(destination, settingsPath);
              yield* claim("edited");
              yield* settleWorkspaceClosure("edited");
              yield* claim("third");
              expect(bytes.at(-1)).toBe(foreign);
              expect(digests(foreign)).toBe(1);
              if (supported) {
                expect(backups).toHaveLength(4);
                expect(sources[3]).toBe(settingsPath);
                expect(yield* fs.readFileString(backups[3] ?? "")).toBe(foreign);
              }
              yield* withWorkspaceClosure("third")(
                fs
                  .writeFileString(settingsPath, "our change")
                  .pipe(
                    Effect.andThen(recordFootprint({ path: settingsPath, change: "modified" })),
                  ),
              );
              yield* rollbackWorkspaceClosure("third");
            }),
            validate: () => Effect.void,
          }),
        ).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest(paths).pipe(
              Layer.provideMerge(NativeReadableFileVersionsTest),
              Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
            ),
          ),
        );
        expect(yield* fs.readFileString(settingsPath)).toBe(foreign);
      } finally {
        hashes.mockRestore();
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect("each incomplete restoration retains its own unchanged settings backup", () =>
  Effect.gen(function* () {
    const { fs, paths, settingsPath, original } = yield* fixture;
    const pending = yield* withTransactionObservations(
      paths,
      runWorkspaceTransaction({
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          for (const id of ["first", "second"]) {
            yield* withWorkspaceClosure(id)(
              runWorkspaceTransaction({
                // A foreign lockfile edit prevents this closure from restoring.
                transition: fs.writeFileString(paths.lockPath, id),
                validate: () => Effect.void,
              }),
            );
            yield* rollbackWorkspaceClosure(id);
          }
          return yield* pendingClosureRestorations;
        }),
        validate: () => Effect.void,
      }),
    ).pipe(
      Effect.provide(
        WorkspaceTransactionScopeTest(paths).pipe(
          Layer.provideMerge(NativeReadableFileVersionsTest),
        ),
      ),
    );
    if (Option.isNone(pending) || pending.value.snapshotDir === undefined)
      return expect.fail("Missing recovery");
    const snapshotDir = pending.value.snapshotDir;
    yield* Effect.addFinalizer(() =>
      fs.remove(snapshotDir, { recursive: true, force: true }).pipe(Effect.orDie),
    );
    const copies = pending.value.failures.flatMap(({ recovery }) =>
      recovery
        .filter((entry) => entry.originalPath === settingsPath)
        .map((entry) => entry.recoveryPath),
    );
    expect(new Set(copies).size).toBe(2);
    for (const copy of copies) expect(yield* fs.readFileString(copy)).toBe(original);
    expect(yield* fs.readFileString(paths.lockPath)).toBe("second");
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["replacement", "interruption"] as const)(
  "an incomplete rollback capture preserves the selected file and releases its new backup on %s",
  (interference) =>
    Effect.gen(function* () {
      const { fs, path, paths, settingsPath, original, foreign } = yield* fixture;
      const backups: string[] = [];
      let entered = false;
      const port = FileSystem.make({
        ...fs,
        copy: (source, file, options) =>
          fs.copy(source, file, options).pipe(
            Effect.tap(() =>
              Effect.gen(function* () {
                if (!file.endsWith(".snap")) return;
                backups.push(file);
                if (interference === "interruption") return yield* Effect.interrupt;
                const before = yield* fs.stat(settingsPath);
                const replacement = settingsPath + ".foreign";
                yield* fs.writeFileString(replacement, foreign);
                if (Option.isSome(before.mtime))
                  yield* fs.utimes(replacement, before.mtime.value, before.mtime.value);
                yield* fs.rename(replacement, settingsPath);
              }),
            ),
          ),
      });
      const observed = yield* Effect.gen(function* () {
        const witness = yield* ReadableFileVersions;
        if ((yield* witness?.version(settingsPath) ?? Effect.succeed(undefined)) === undefined)
          return undefined;
        const task = yield* withTransactionObservations(
          paths,
          runWorkspaceTransaction({
            targets: [settingsPath],
            claimDefaultTargets: false,
            transition: Effect.sync(() => {
              entered = true;
            }),
            validate: () => Effect.void,
          }),
        ).pipe(Effect.forkChild);
        return yield* Fiber.await(task);
      }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest(paths).pipe(
            Layer.provideMerge(NativeReadableFileVersionsTest),
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
      if (observed === undefined) return;
      expect(Exit.isFailure(observed)).toBe(true);
      expect(Exit.hasInterrupts(observed)).toBe(interference === "interruption");
      expect(entered).toBe(false);
      expect(yield* fs.readFileString(settingsPath)).toBe(
        interference === "interruption" ? original : foreign,
      );
      expect(backups).toHaveLength(1);
      expect(yield* fs.exists(path.dirname(backups[0] ?? ""))).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "an unversioned document port observes and copies the real rollback target for each unit",
  () =>
    Effect.gen(function* () {
      const { fs, paths, settingsPath, original, foreign } = yield* fixture;
      const copies: string[] = [];
      const reads: string[] = [];
      const port = FileSystem.make({
        ...fs,
        readFile: (file) =>
          fs.readFile(file).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (file === settingsPath) reads.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
        copy: (source, to, options) =>
          fs.copy(source, to, options).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (to.endsWith(".snap")) copies.push(source);
              }),
            ),
          ),
      });
      const claim = (id: string) => withWorkspaceClosure(id)(protectWorkspacePath(settingsPath));
      yield* withTransactionObservations(
        paths,
        runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            yield* claim("first");
            yield* settleWorkspaceClosure("first");
            yield* claim("second");
            yield* settleWorkspaceClosure("second");
            yield* fs.writeFileString(settingsPath, foreign);
            yield* claim("foreign");
            expect(copies).toEqual([settingsPath, settingsPath, settingsPath]);
            expect(reads).toEqual([original, original, foreign]);
          }),
          validate: () => Effect.void,
        }),
      ).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest(paths).pipe(
            Layer.provideMerge(
              Layer.succeed(ReadableFileVersions, {
                fileSystem: port,
                version: () => Effect.succeed(undefined),
              }),
            ),
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "an insertion receipt reuses only the admitted preimage with identical UTF-8 bytes and physical source",
  () =>
    Effect.gen(function* () {
      const { fs, settingsPath } = yield* fixture;
      const before = '{"value":"é"}';
      const after = '{"value":"é","new":2}';
      const port = FileSystem.make({ ...fs });
      const hashes = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
        (probe) => Effect.sync(() => probe.mockRestore()),
      );
      const matches = (input: unknown, text: string) =>
        typeof input === "string"
          ? input === text
          : input instanceof Uint8Array && Buffer.from(input).equals(Buffer.from(text));
      const count = (text: string) =>
        hashes.mock.calls.filter(([input]) => matches(input, text)).length;
      const receipt = (source: FileSystem.FileSystem, file = settingsPath) =>
        deriveStructuralInverse(before, after, { fs: source, file });
      yield* fs.writeFileString(settingsPath, before);
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          const selected = yield* admittedFileContent(port, settingsPath);
          if (Option.isNone(selected))
            return yield* Effect.die("Expected the admitted settings bytes");
          const original = yield* selected.value.sha256;
          expect(count(before)).toBe(1);
          expect(Option.getOrUndefined(yield* receipt(port))?.beforeSha256).toBe(original);
          expect(count(before)).toBe(1);
          const undo = yield* deriveStructuralInverse("{}", before, {
            fs: port,
            file: settingsPath,
          });
          if (Option.isNone(undo)) return expect.fail("Expected a two-sided structural inverse");
          expect(
            yield* applyStructuralInverse(before, undo.value, { fs: port, file: settingsPath }),
          ).toEqual(Option.some("{}"));
          expect(count(before)).toBe(1);
          expect(
            yield* applyStructuralInverse(before, undo.value, { fs, file: settingsPath }),
          ).toEqual(Option.some("{}"));
          expect(count(before)).toBe(2);
          yield* receipt(fs);
          yield* receipt(port, settingsPath + "-other");
          expect(count(before)).toBe(4);

          const invalid = Buffer.concat([
            Buffer.from('{"value":"'),
            Buffer.from([0xff]),
            Buffer.from('"}'),
          ]);
          yield* fs.writeFile(settingsPath, invalid);
          const replaced = yield* admittedFileContent(port, settingsPath);
          if (Option.isNone(replaced)) return yield* Effect.die("Expected the replacement bytes");
          const binary = yield* replaced.value.sha256;
          const decoded = new TextDecoder().decode(invalid);
          const changed = yield* deriveStructuralInverse(
            decoded,
            decoded.replace("}", ',"new":2}'),
            { fs: port, file: settingsPath },
          );
          expect(Option.isSome(changed)).toBe(true);
          expect(Option.getOrUndefined(changed)?.beforeSha256).not.toBe(binary);
          expect(count(decoded)).toBe(1);
        }),
      ).pipe(
        Effect.provide(
          NativeReadableFileVersionsTest.pipe(
            Layer.provide(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
      yield* receipt(port);
      expect(count(before)).toBe(5);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "the receipt and a new rollback claim reuse the verified publication digest only for the same observed bytes",
  () =>
    Effect.gen(function* () {
      const { fs, paths, settingsPath } = yield* fixture;
      const before = '{"known":1}';
      const after = '{"known":1,"new":2}';
      const changed = after.replace("2", "3");
      yield* fs.writeFileString(settingsPath, before);
      const reads: string[] = [];
      const port = FileSystem.make({
        ...fs,
        readFile: (target) =>
          fs.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (target === settingsPath) reads.push(Buffer.from(bytes).toString("utf8"));
              }),
            ),
          ),
      });
      const hashes = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
        (probe) => Effect.sync(() => probe.mockRestore()),
      );
      const sameInput = (input: unknown, text: string) =>
        typeof input === "string"
          ? input === text
          : input instanceof Uint8Array && Buffer.from(input).equals(Buffer.from(text));
      const digests = (text: string) =>
        hashes.mock.calls.filter(([input]) => sameInput(input, text)).length;
      const first = runWorkspaceTransaction({
        targets: [settingsPath],
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          yield* writeFileAtomic(port, {
            targetPath: settingsPath,
            content: after,
            mapError: ({ cause }) => cause,
            onPublished: (publication) =>
              recordFilePublication({ path: settingsPath, change: "modified" }, publication),
          });
          const inverse = (source: FileSystem.FileSystem, text: string) =>
            deriveStructuralInverse(before, text, { fs: source, file: settingsPath });
          expect(reads.filter((raw) => raw === after)).toHaveLength(1);
          const actual = yield* port.readFileString(settingsPath);
          expect(reads.filter((raw) => raw === after)).toHaveLength(2);
          const receipt = yield* inverse(port, actual);
          expect(Option.isSome(receipt)).toBe(true);
          yield* protectWorkspacePath(settingsPath);
          expect(reads.filter((raw) => raw === after)).toHaveLength(3);
          expect(digests(after)).toBe(1);

          expect(yield* inverse(fs, actual)).toEqual(receipt);
          expect(digests(after)).toBe(2);
          yield* fs.writeFileString(settingsPath, changed);
          const foreign = yield* port.readFileString(settingsPath);
          expect(yield* inverse(port, foreign)).not.toEqual(receipt);
          expect(digests(foreign)).toBe(1);
          const refusal = yield* protectWorkspacePath(settingsPath).pipe(Effect.flip);
          expect(refusal.cause).toBe("foreign-change");
          expect(reads.at(-1)).toBe(changed);
          expect(digests(foreign)).toBe(2);
        }),
        validate: () => Effect.void,
      });
      const second = runWorkspaceTransaction({
        targets: [],
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          const previous = digests(after);
          yield* deriveStructuralInverse(before, after, { fs: port, file: settingsPath });
          expect(digests(after)).toBe(previous + 1);
        }),
        validate: () => Effect.void,
      });
      yield* first.pipe(
        Effect.andThen(second),
        Effect.provide(
          WorkspaceTransactionScopeTest(paths).pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
      expect(yield* fs.readFileString(settingsPath)).toBe(changed);
      yield* deriveStructuralInverse(before, after, { fs: port, file: settingsPath });
      expect(digests(after)).toBe(4);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "a locked native text reader and its binary rollback claim confirm one file and preserve a foreign replacement",
  () =>
    Effect.gen(function* () {
      const { fs, path, paths, settingsPath } = yield* fixture;
      const file = path.join(path.dirname(settingsPath), ".mcp.json");
      const native = Uint8Array.from([239, 187, 191, 123, 255, 125]);
      const foreign = Uint8Array.from([239, 187, 191, 123, 254, 125]);
      yield* fs.writeFile(file, native);
      const reads: Uint8Array[] = [];
      let backupReads = 0;
      const captured = FileSystem.make({
        ...fs,
        readFile: (target) =>
          fs.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (target === file) reads.push(Uint8Array.from(bytes));
                if (target.endsWith(".snap")) backupReads++;
              }),
            ),
          ),
      });
      const run = (replace: boolean) =>
        withTransactionObservations(
          {},
          runWorkspaceTransaction({
            claimDefaultTargets: false,
            transition: Effect.gen(function* () {
              const version = yield* ReadableFileVersions;
              const supported =
                version !== undefined && (yield* version.version(file)) !== undefined;
              expect(yield* readNativeTextUnderWriteLock(captured, file)).toBe("{�}");
              if (replace) {
                yield* fs.writeFile(file + ".foreign", foreign);
                yield* fs.rename(file + ".foreign", file);
              }
              const priorBackupReads = backupReads;
              yield* withWorkspaceClosure("manager")(protectWorkspacePath(file));
              expect(backupReads).toBe(priorBackupReads);
              expect([...reads]).toEqual(
                replace ? [native, foreign] : supported ? [native] : [native, native],
              );
              yield* withWorkspaceClosure("manager")(
                fs
                  .writeFileString(file, "mine")
                  .pipe(Effect.andThen(recordFootprint({ path: file, change: "modified" }))),
              );
              yield* rollbackWorkspaceClosure("manager");
              expect(Uint8Array.from(yield* fs.readFile(file))).toEqual(replace ? foreign : native);
            }),
            validate: () => Effect.void,
          }),
        );
      yield* run(false).pipe(
        Effect.andThen(
          Effect.sync(() => {
            reads.length = 0;
          }),
        ),
        Effect.andThen(run(true)),
        Effect.provide(
          WorkspaceTransactionScopeTest(paths).pipe(
            Layer.provideMerge(NativeReadableFileVersionsTest),
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, captured)),
          ),
        ),
      );
      const substitute = {
        ...captured,
        readFileString: () => Effect.succeed("substitute text port"),
      };
      expect(yield* readNativeTextUnderWriteLock(substitute, file)).toBe("substitute text port");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "native consumer readback confirms locked bytes and reacquires a replaced file on the same host",
  () =>
    Effect.gen(function* () {
      const { fs, path, settingsPath } = yield* fixture;
      const file = path.join(path.dirname(settingsPath), ".mcp.json");
      yield* fs.writeFileString(file, "before");
      const returned: string[] = [];
      const port = FileSystem.make({
        ...fs,
        readFile: (selected) =>
          fs.readFile(selected).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (selected === file) returned.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          const versions = yield* ReadableFileVersions;
          const stable = versions !== undefined && (yield* versions.version(file)) !== undefined;
          expect(yield* readNativeTextUnderWriteLock(port, file)).toBe("before");
          expect(yield* readSelectedFileText(port, file)).toBe("before");
          expect(returned).toEqual(stable ? ["before"] : ["before", "before"]);
          yield* fs.writeFileString(file + ".next", "edited");
          yield* fs.rename(file + ".next", file);
          expect(yield* readSelectedFileText(port, file)).toBe("edited");
          expect(returned.at(-1)).toBe("edited");
          const other = { ...port, readFileString: () => Effect.succeed("substituted") };
          expect(yield* readSelectedFileText(other, file)).toBe("substituted");
          yield* fs.remove(file);
          const absent = yield* Effect.flip(readSelectedFileText(port, file));
          expect(absent.reason._tag).toBe("NotFound");
        }),
      ).pipe(
        Effect.provide(
          NativeReadableFileVersionsTest.pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each([false, true])(
  "a locked projection receipt and its journal share the original store and retain a replacement %s",
  (replaced) =>
    Effect.gen(function* () {
      const { fs, path, paths, settingsPath } = yield* fixture;
      yield* fs.makeDirectory(paths.workspaceDir);
      const file = path.join(paths.workspaceDir, "projection-containers.json");
      const original = '{"version":1,"entries":[],"createdDirectories":[]} ';
      const foreign = original.slice(0, -1) + "\n";
      yield* fs.writeFileString(file, original);
      const reads: string[] = [];
      const counted = FileSystem.make({
        ...fs,
        readFile: (target) =>
          fs.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (target === file) reads.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      const identity = yield* captureContainerIdentity({
        nativeRoot: path.dirname(settingsPath),
        target: settingsPath,
      });
      yield* withTransactionObservations(
        {},
        runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            const locks = yield* makeWorkspaceFileWriteLocks;
            const versions = yield* ReadableFileVersions;
            const supported =
              versions !== undefined && (yield* versions.version(file)) !== undefined;
            yield* updateContainerReceipts(
              paths.workspaceDir,
              (entries) => [...entries, { unit: "projection", kind: "inserted-key", identity }],
              {
                withLock: locks.service.withLock,
                createDirectory: (target) => fs.makeDirectory(target).pipe(Effect.as(true)),
                retire: (target) => fs.remove(target),
                write: (target, _next, prior) =>
                  Effect.gen(function* () {
                    expect(prior.text).toEqual(Option.some(original));
                    if (replaced) {
                      yield* fs.writeFileString(target + ".replacement", foreign);
                      yield* fs.rename(target + ".replacement", target);
                    }
                    yield* protectWorkspacePath(target);
                    expect(reads).toEqual(
                      replaced
                        ? [original, foreign]
                        : supported
                          ? [original]
                          : [original, original],
                    );
                  }),
              },
            );
          }),
          validate: () => Effect.void,
        }),
      ).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest(paths).pipe(
            Layer.provideMerge(NativeReadableFileVersionsTest),
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, counted)),
          ),
        ),
      );
      expect(yield* fs.readFileString(file)).toBe(replaced ? foreign : original);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each([false, true])(
  "an MCP writer checks the locked native bytes against the first journal copy after an intervening edit %s",
  (edit) =>
    Effect.gen(function* () {
      const { fs, path, paths, settingsPath } = yield* fixture;
      const file = path.join(path.dirname(settingsPath), ".mcp.json");
      const original = '{"v":"a"}';
      const foreign = '{"v":"b"}';
      yield* fs.writeFileString(file, original);
      const selected: string[] = [];
      const port = FileSystem.make({
        ...fs,
        readFile: (target) =>
          fs.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (target === file) selected.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      yield* withTransactionObservations(
        {},
        runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: withWorkspaceClosure("native writer")(
            Effect.gen(function* () {
              const locks = yield* makeWorkspaceFileWriteLocks;
              yield* protectWorkspacePath(file);
              expect(selected).toEqual([original]);
              if (edit) yield* fs.writeFileString(file, foreign);
              yield* locks.service.withLock(
                file,
                Effect.gen(function* () {
                  expect(yield* readNativeTextUnderWriteLock(port, file)).toBe(
                    edit ? foreign : original,
                  );
                  const check = yield* protectWorkspacePath(file).pipe(Effect.result);
                  if (edit)
                    expect(check).toMatchObject({
                      _tag: "Failure",
                      failure: { cause: "foreign-change" },
                    });
                  else expect(check._tag).toBe("Success");
                }),
              );
              expect(selected.slice(1)).toContain(edit ? foreign : original);
            }),
          ),
          validate: () => Effect.void,
        }),
      ).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest(paths).pipe(
            Layer.provideMerge(NativeReadableFileVersionsTest),
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port)),
          ),
        ),
      );
      expect(yield* fs.readFileString(file)).toBe(edit ? foreign : original);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
