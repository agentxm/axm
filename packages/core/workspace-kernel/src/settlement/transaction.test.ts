import { createSymlink } from "../workspace-state/workspace/create-symlink.js";
import { resolveObservedNativeEntry } from "../locations/native-address.js";
import { NativePlatformTest } from "../locations/testing.js";
import * as nodeFs from "node:fs";
import { Hash } from "node:crypto";
import { getDefaultHighWaterMark } from "node:stream";
import * as os from "node:os";
import * as nodePath from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import { makeWorkspaceFileWriteLocks } from "./file-write-locks.js";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as PlatformError from "effect/PlatformError";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { MaxOpsBeforeYield } from "effect/Scheduler";
import * as Tracer from "effect/Tracer";

import * as Data from "effect/Data";

import { protectSelectedWorkspaceEntry, protectWorkspacePath } from "./context.js";
import { moveWorkspaceDirectory } from "./directory-move.js";
import { observePathState } from "./path-state.js";
import { createWorkspaceDirectories } from "./runtime-directories.js";
import {
  rollbackWorkspaceClosure,
  settleWorkspaceClosure,
  withWorkspaceClosure,
} from "./transaction.js";
import { recordCreatedDirectory, recordFootprint } from "./footprint-recorder.js";
import {
  TransitionLockError,
  WorkspaceRestorationIncomplete,
  type WorkspaceTransactionFailure,
} from "./errors.js";
import { WorkspaceTransactionScope } from "./scope.js";
import { makeWorkspaceTransactionScope } from "./live.js";
import { makeWorkspaceTransitionLock, type WorkspaceTransitionLock } from "./transition-lock.js";
import { runWorkspaceTransaction as runWorkspaceTransactionInScope } from "./testing.js";
import type { WorkspaceTransactionArgs } from "./scope.js";

/** The step failure a transition raises in these tests: a typed, detailed reason. */
class StepFailure extends Data.TaggedError("StepFailure")<{
  readonly category: string;
  readonly detail: string;
}> {}

/** One production scope per workspace directory, with the process lock. */
const scopeFor = (workspaceDir: string, lock?: WorkspaceTransitionLock) =>
  Layer.effect(
    WorkspaceTransactionScope,
    makeWorkspaceTransactionScope(
      {
        workspaceDir,
        settingsPath: nodePath.join(nodePath.dirname(workspaceDir), "axm.json"),
        lockPath: nodePath.join(nodePath.dirname(workspaceDir), "axm.lock"),
      },
      lock,
    ),
  );

/**
 * Run one transaction in a fresh scope for `workspaceDir`. Tests declare
 * their targets explicitly, so the scope's default settings and lock targets
 * are not claimed.
 */
const runWorkspaceTransaction = <A, E, R>(
  args: WorkspaceTransactionArgs<A, E, R> & { readonly workspaceDir: string },
) => {
  const { workspaceDir, ...rest } = args;
  return runWorkspaceTransactionInScope({ claimDefaultTargets: false, ...rest }).pipe(
    Effect.provide(scopeFor(workspaceDir)),
  );
};

const detailOf = (
  error: StepFailure | WorkspaceTransactionFailure | WorkspaceRestorationIncomplete,
): string =>
  error._tag === "StepFailure"
    ? error.detail
    : error._tag === "WorkspaceRestorationIncomplete"
      ? `restoration-incomplete:${error.snapshotDir ?? "<none>"}`
      : `machinery:${error._tag}`;

const withContext = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(NativePlatformTest));

describe("runWorkspaceTransaction", () => {
  let tempDir: string;
  let workspaceDir: string;
  let settingsPath: string;
  let canonicalPath: string;

  beforeEach(() => {
    tempDir = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "workspace-transaction-test-"));
    workspaceDir = nodePath.join(tempDir, ".axm");
    settingsPath = nodePath.join(tempDir, "axm.json");
    canonicalPath = nodePath.join(tempDir, "agent_extensions", "demo");
    nodeFs.mkdirSync(canonicalPath, { recursive: true });
    nodeFs.writeFileSync(settingsPath, '{"future":{"value":1}}\n');
    nodeFs.writeFileSync(nodePath.join(canonicalPath, "content.txt"), "before\n");
  });

  afterEach(() => {
    nodeFs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect.each(["live names", "stale names"] as const)(
    "selected link publication after a case-only rename uses %s at its native grant",
    (mode) =>
      withContext(
        Effect.gen(function* () {
          const host = yield* FileSystem.FileSystem;
          const parent = nodePath.join(nodeFs.realpathSync(tempDir), "native");
          const link = nodePath.join(parent, "selected"),
            changed = nodePath.join(parent, "Selected");
          const payload = nodePath.join(parent, "new");
          yield* host.makeDirectory(parent);
          yield* host.writeFileString(payload, "new");
          yield* host.symlink("old", link);
          const before = nodeFs.lstatSync(link).ino;
          const names = yield* host.readDirectory(parent);
          let armed = false,
            admitted = false,
            challenged = false,
            postGrantListings = 0,
            removed = false;
          const lexical = (file: string) =>
            challenged && !removed && file === link ? changed : file;
          const port = FileSystem.make({
            ...host,
            lstat: (file) => host.lstat(lexical(file)),
            stat: (file) => host.stat(lexical(file)),
            readLink: (file) => host.readLink(lexical(file)),
            remove: (file, options) =>
              host.remove(lexical(file), options).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (file === link) removed = true;
                  }),
                ),
              ),
            readDirectory: (dir, options) =>
              host.readDirectory(dir, options).pipe(
                Effect.map((actual) => {
                  if (!(dir === parent && admitted)) return actual;
                  postGrantListings++;
                  return mode === "stale names" ? names : actual;
                }),
              ),
          });
          const tracer = Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options),
                end = span.end.bind(span);
              if (armed && !challenged && options.name === "axm.native.admit-claim") {
                nodeFs.renameSync(link, link + "-moving");
                nodeFs.renameSync(link + "-moving", changed);
                expect(nodeFs.lstatSync(changed).ino).toBe(before);
                expect(nodeFs.readlinkSync(changed)).toBe("old");
                admitted = true;
                challenged = true;
                span.end = (now, exit) => {
                  admitted = false;
                  end(now, exit);
                };
              }
              return span;
            },
          });
          const result = yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [],
            transition: Effect.gen(function* () {
              const selection = yield* resolveObservedNativeEntry(link);
              armed = true;
              return yield* createSymlink({ target: payload, link: selection });
            }),
            validate: () => Effect.void,
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, port),
            Effect.withTracer(tracer),
            Effect.result,
          );
          expect(challenged).toBe(true);
          expect(postGrantListings).toBe(1);
          if (mode === "live names") {
            expect(result).toMatchObject({
              _tag: "Failure",
              failure: { cause: "native-alias-changed" },
            });
            expect(removed).toBe(false);
            expect(nodeFs.lstatSync(changed).ino).toBe(before);
            expect(nodeFs.readlinkSync(changed)).toBe("old");
          } else {
            expect(result).toMatchObject({ _tag: "Success", success: "replaced" });
            expect(removed).toBe(true);
            expect(nodeFs.readlinkSync(link)).toBe("new");
          }
        }),
      ),
  );

  it.effect(
    "concurrent closures read independently and share one digest for each selected version",
    () =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const file = nodePath.join(canonicalPath, "content.txt");
          const limit = getDefaultHighWaterMark(false);
          const first = Buffer.alloc(Math.ceil(limit / 2), 65);
          const edited = Buffer.alloc(first.length, 66);
          const large = Buffer.alloc(limit + 1, 67);
          nodeFs.writeFileSync(file, first);
          const secondRead = yield* Deferred.make<void>();
          let reads = 0;
          const port = {
            ...fs,
            readFile: (name: string) =>
              fs.readFile(name).pipe(
                Effect.tap(() =>
                  Effect.gen(function* () {
                    const arrival = ++reads;
                    if (arrival === 1) yield* Deferred.await(secondRead);
                    if (arrival === 2) yield* Deferred.succeed(secondRead, undefined);
                  }),
                ),
              ),
          };
          const hashes = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (spy) => Effect.sync(() => spy.mockRestore()),
          );
          const matches = (input: unknown, bytes: Buffer) =>
            input instanceof Uint8Array && bytes.equals(input);
          const count = (bytes: Buffer) =>
            hashes.mock.calls.filter(([input]) => matches(input, bytes)).length;
          const read = observePathState(port, path, file);
          const parallel = Effect.all(
            [withWorkspaceClosure("first")(read), withWorkspaceClosure("second")(read)],
            { concurrency: 2 },
          ).pipe(Effect.provideService(MaxOpsBeforeYield, 5));
          yield* runWorkspaceTransaction({
            workspaceDir,
            transition: Effect.gen(function* () {
              const [left, right] = yield* parallel;
              expect(left).toEqual(right);
              expect([reads, count(first)]).toEqual([2, 1]);
              nodeFs.writeFileSync(file, edited);
              const [changed, confirmed] = yield* parallel;
              expect(changed).not.toEqual(left);
              expect(confirmed).toEqual(changed);
              expect([reads, count(edited)]).toEqual([4, 1]);
              const other = observePathState({ ...port }, path, file);
              yield* other;
              yield* other;
              expect(count(edited)).toBe(3);
              nodeFs.writeFileSync(file, large);
              yield* parallel;
              expect([reads, count(large)]).toEqual([8, 2]);
            }),
            validate: () => Effect.void,
          });
          nodeFs.writeFileSync(file, edited);
          yield* runWorkspaceTransaction({
            workspaceDir,
            transition: read,
            validate: () => Effect.void,
          });
          expect([reads, count(edited)]).toEqual([9, 4]);
        }).pipe(Effect.scoped),
      ),
  );

  it.effect.each(["empty directory", "dangling symlink"] as const)(
    "a directory move leaves an already occupied %s destination intact",
    (kind) =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const destination = nodePath.join(tempDir, "occupied");
          if (kind === "empty directory") yield* fs.makeDirectory(destination);
          else yield* fs.symlink("./missing", destination);
          const target = nodeFs.lstatSync(destination);
          const source = nodeFs.lstatSync(canonicalPath);
          const failure = yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [canonicalPath, destination],
            transition: moveWorkspaceDirectory(canonicalPath, destination),
            validate: () => Effect.void,
          }).pipe(Effect.flip);
          expect(failure._tag).toBe("WorkspaceSnapshotError");
          expect(nodeFs.lstatSync(canonicalPath).ino).toBe(source.ino);
          expect(nodeFs.lstatSync(destination).ino).toBe(target.ino);
          if (kind === "empty directory") expect(nodeFs.readdirSync(destination)).toEqual([]);
          else expect(nodeFs.readlinkSync(destination)).toBe("./missing");
        }),
      ),
  );

  it.effect.each([
    "same-length edit",
    "replacement file",
    "replacement directory",
    "redirected link",
  ] as const)("a directory move rejects a %s after taking its rollback snapshot", (change) =>
    withContext(
      Effect.gen(function* () {
        const file = nodePath.join(canonicalPath, "content.txt");
        const link = nodePath.join(canonicalPath, "relative");
        const destination = nodePath.join(tempDir, "authored");
        nodeFs.symlinkSync("content.txt", link);
        yield* runWorkspaceTransaction({
          workspaceDir,
          targets: [canonicalPath, destination],
          transition: Effect.gen(function* () {
            switch (change) {
              case "same-length edit":
                nodeFs.writeFileSync(file, "edited\n");
                break;
              case "replacement file":
                nodeFs.renameSync(file, nodePath.join(tempDir, "old-file"));
                nodeFs.writeFileSync(file, "before\n");
                break;
              case "replacement directory": {
                const original = nodePath.join(tempDir, "old-directory");
                nodeFs.renameSync(canonicalPath, original);
                nodeFs.mkdirSync(canonicalPath);
                for (const name of nodeFs.readdirSync(original))
                  nodeFs.renameSync(
                    nodePath.join(original, name),
                    nodePath.join(canonicalPath, name),
                  );
                break;
              }
              case "redirected link":
                nodeFs.unlinkSync(link);
                nodeFs.symlinkSync("other.txt", link);
                break;
            }
            const refusal = yield* moveWorkspaceDirectory(canonicalPath, destination).pipe(
              Effect.flip,
            );
            expect(refusal).toMatchObject({
              _tag: "WorkspaceSnapshotError",
              cause: "directory-move-preimage-changed",
            });
            expect(nodeFs.existsSync(destination)).toBe(false);
            expect(nodeFs.readFileSync(file, "utf8")).toBe(
              change === "same-length edit" ? "edited\n" : "before\n",
            );
            expect(nodeFs.readlinkSync(link)).toBe(
              change === "redirected link" ? "other.txt" : "content.txt",
            );
          }),
          validate: () => Effect.void,
        });
      }),
    ),
  );

  it.effect("rollback preserves a moved directory whose bytes changed in place", () =>
    withContext(
      Effect.gen(function* () {
        const destination = nodePath.join(tempDir, "authored");
        const original = nodeFs.lstatSync(canonicalPath).ino;
        const result = yield* runWorkspaceTransaction({
          workspaceDir,
          targets: [canonicalPath, destination],
          transition: Effect.gen(function* () {
            yield* moveWorkspaceDirectory(canonicalPath, destination);
            nodeFs.writeFileSync(nodePath.join(destination, "content.txt"), "edited\n");
            return yield* new StepFailure({ category: "test", detail: "rollback" });
          }),
          validate: () => Effect.void,
        }).pipe(Effect.flip);
        if (!(result instanceof WorkspaceRestorationIncomplete))
          return expect.unreachable("Expected retained recovery evidence");
        try {
          expect(nodeFs.lstatSync(destination).ino).toBe(original);
          expect(nodeFs.readFileSync(nodePath.join(destination, "content.txt"), "utf8")).toBe(
            "edited\n",
          );
          expect(nodeFs.existsSync(canonicalPath)).toBe(false);
        } finally {
          if (result.snapshotDir)
            nodeFs.rmSync(result.snapshotDir, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect.each(["same-byte child replacement", "corrupted backup"] as const)(
    "rollback independently detects a %s after returning the directory by rename",
    (change) =>
      withContext(
        Effect.gen(function* () {
          const host = yield* FileSystem.FileSystem;
          const source = nodeFs.realpathSync(canonicalPath);
          const authored = nodePath.join(nodeFs.realpathSync(tempDir), "authored");
          const file = nodePath.join(source, "content.txt");
          const rootId = nodeFs.lstatSync(source).ino,
            childId = nodeFs.lstatSync(file).ino;
          let donor: string | undefined,
            challenged = false;
          const port = FileSystem.make({
            ...host,
            copy: (from, to, options) =>
              host.copy(from, to, options).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (from === source && to.endsWith(".snap"))
                      donor = nodePath.join(to, "content.txt");
                  }),
                ),
              ),
            rename: (from, to) =>
              host.rename(from, to).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (from !== authored || to !== source) return;
                    if (!donor) throw new Error("Expected the completed original directory copy");
                    challenged = true;
                    if (change === "same-byte child replacement") {
                      const replacement = nodePath.join(tempDir, "replacement");
                      nodeFs.writeFileSync(replacement, nodeFs.readFileSync(file));
                      nodeFs.renameSync(replacement, file);
                    } else nodeFs.writeFileSync(donor, "edited\n");
                  }),
                ),
              ),
          });
          const failure = yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [source, authored],
            transition: moveWorkspaceDirectory(source, authored).pipe(
              Effect.andThen(Effect.fail("refused")),
            ),
            validate: () => Effect.void,
          }).pipe(Effect.provideService(FileSystem.FileSystem, port), Effect.flip);
          if (!(failure instanceof WorkspaceRestorationIncomplete))
            return expect.unreachable(
              "The failed directory recovery must retain its independent backup",
            );
          try {
            expect(challenged).toBe(true);
            expect(failure.restorationCause).toMatchObject({
              step: change === "corrupted backup" ? "verify" : "foreign-change",
            });
            expect(failure.retained).toContain(
              nodePath.relative(nodeFs.realpathSync(tempDir), source),
            );
            expect(nodeFs.lstatSync(source).ino).toBe(rootId);
            expect(nodeFs.lstatSync(file).ino === childId).toBe(change === "corrupted backup");
            expect(nodeFs.readFileSync(file, "utf8")).toBe("before\n");
            expect(donor && nodeFs.readFileSync(donor, "utf8")).toBe(
              change === "corrupted backup" ? "edited\n" : "before\n",
            );
            expect(nodeFs.existsSync(authored)).toBe(false);
          } finally {
            if (failure.snapshotDir)
              nodeFs.rmSync(failure.snapshotDir, { recursive: true, force: true });
          }
        }),
      ),
  );

  it.effect.each(["closure", "transaction"] as const)(
    "a later %s failure returns the original moved directory and restores both documents",
    (boundary) =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const destination = nodePath.join(tempDir, "skills", "demo");
          const lock = nodePath.join(tempDir, "axm.lock");
          const originalSettings = nodeFs.readFileSync(settingsPath);
          nodeFs.writeFileSync(lock, "original lock\n");
          const payload = nodePath.join(canonicalPath, "content.txt");
          nodeFs.symlinkSync("./content.txt", nodePath.join(canonicalPath, "relative"));
          nodeFs.symlinkSync("../missing", nodePath.join(canonicalPath, "dangling"));
          const original = nodeFs.lstatSync(canonicalPath).ino;
          const originalFile = nodeFs.lstatSync(payload).ino;
          const failure = new StepFailure({ category: "validation", detail: "later-failure" });
          const apply = Effect.gen(function* () {
            for (const target of [canonicalPath, destination, settingsPath, lock])
              yield* protectWorkspacePath(target);
            yield* moveWorkspaceDirectory(canonicalPath, destination);
            expect(nodeFs.lstatSync(destination).ino).toBe(original);
            expect(nodeFs.existsSync(canonicalPath)).toBe(false);
            for (const target of [settingsPath, lock]) {
              yield* fs.writeFileString(target, "changed");
              yield* recordFootprint({ path: target, change: "modified" });
            }
            return yield* failure;
          });
          if (boundary === "closure") {
            yield* runWorkspaceTransaction({
              workspaceDir,
              transition: withWorkspaceClosure("adopt")(apply).pipe(
                Effect.catchTag("StepFailure", () => rollbackWorkspaceClosure("adopt")),
              ),
              validate: () => Effect.void,
            });
          } else {
            const error = yield* runWorkspaceTransaction({
              workspaceDir,
              transition: apply,
              validate: () => Effect.void,
            }).pipe(Effect.flip);
            expect(error).toBe(failure);
          }
          expect(nodeFs.lstatSync(canonicalPath).ino).toBe(original);
          expect(nodeFs.lstatSync(payload).ino).toBe(originalFile);
          expect(nodeFs.readFileSync(payload, "utf8")).toBe("before\n");
          expect(nodeFs.readlinkSync(nodePath.join(canonicalPath, "relative"))).toBe(
            "./content.txt",
          );
          expect(nodeFs.readlinkSync(nodePath.join(canonicalPath, "dangling"))).toBe("../missing");
          expect(nodeFs.existsSync(nodePath.dirname(destination))).toBe(false);
          expect(nodeFs.readFileSync(settingsPath)).toEqual(originalSettings);
          expect(nodeFs.readFileSync(lock, "utf8")).toBe("original lock\n");
        }),
      ),
  );

  it.effect(
    "a queued workspace file claim uses its original bounded selection and refuses a retarget before entering the writer",
    () =>
      withContext(
        Effect.gen(function* () {
          const host = yield* FileSystem.FileSystem;
          const root = yield* host.realPath(tempDir);
          const first = nodePath.join(root, "first"),
            second = nodePath.join(root, "second"),
            alias = nodePath.join(root, "alias");
          yield* host.writeFileString(first, "original");
          yield* host.writeFileString(second, "external");
          yield* host.symlink(first, alias);
          let resolves = 0,
            prepared = false,
            entered = false;
          const fs: FileSystem.FileSystem = {
            ...host,
            realPath: (file) =>
              Effect.suspend(() => {
                if (file === alias) resolves++;
                return host.realPath(file);
              }),
          };
          yield* Effect.gen(function* () {
            const locks = yield* makeWorkspaceFileWriteLocks;
            const active = yield* Deferred.make<void>(),
              release = yield* Deferred.make<void>(),
              waiting = yield* Deferred.make<void>();
            const owner = yield* locks.service
              .withLock(
                first,
                Deferred.succeed(active, undefined).pipe(Effect.andThen(Deferred.await(release))),
              )
              .pipe(Effect.forkChild);
            yield* Deferred.await(active);
            const trace = Tracer.make({
              span(options) {
                if (prepared && options.name === "axm.wait.file-lock")
                  Deferred.doneUnsafe(waiting, Effect.void);
                return new Tracer.NativeSpan(options);
              },
            });
            const waiter = yield* runWorkspaceTransaction({
              workspaceDir,
              transition: Effect.sync(() => {
                prepared = true;
              }).pipe(
                Effect.andThen(
                  locks.service
                    .withLock(
                      alias,
                      Effect.sync(() => {
                        entered = true;
                      }),
                    )
                    .pipe(Effect.result),
                ),
              ),
              validate: () => Effect.void,
            }).pipe(Effect.withTracer(trace), Effect.forkChild);
            yield* Deferred.await(waiting);
            expect(resolves).toBe(1);
            yield* fs.remove(alias);
            yield* fs.symlink(second, alias);
            yield* Deferred.succeed(release, undefined);
            yield* Fiber.join(owner);
            const result = yield* Fiber.join(waiter);
            expect(result._tag).toBe("Failure");
            if (result._tag === "Failure")
              expect(result.failure.cause).toBe("native-alias-changed");
            expect(entered).toBe(false);
            expect(resolves).toBe(2);
            expect(yield* fs.readFileString(first)).toBe("original");
            expect(yield* fs.readFileString(second)).toBe("external");
          }).pipe(Effect.provideService(FileSystem.FileSystem, fs));
        }).pipe(Effect.scoped),
      ),
  );

  it.effect(
    "recording a nested publication reads its ancestors without opening an unrelated sibling",
    () =>
      withContext(
        Effect.gen(function* () {
          const host = yield* FileSystem.FileSystem;
          const root = yield* host.realPath(tempDir);
          const parent = nodePath.join(root, "new");
          const nested = nodePath.join(parent, "nested");
          const owned = nodePath.join(nested, "owned");
          const foreign = nodePath.join(nested, "foreign");
          const payloads: string[] = [];
          let recording = false;
          const fs = {
            ...host,
            readFile: (target: string) =>
              Effect.suspend(() => {
                if (recording) payloads.push(target);
                return host.readFile(target);
              }),
          };
          const outcome = yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [parent],
            transition: Effect.gen(function* () {
              yield* fs.makeDirectory(nested, { recursive: true });
              yield* fs.writeFileString(owned, "AXM");
              yield* fs.writeFileString(foreign, "external");
              recording = true;
              yield* recordFootprint({ path: owned, change: "created" }).pipe(
                Effect.ensuring(
                  Effect.sync(() => {
                    recording = false;
                  }),
                ),
              );
              return yield* new StepFailure({ category: "internal", detail: "forced rollback" });
            }),
            validate: () => Effect.void,
          }).pipe(Effect.provideService(FileSystem.FileSystem, fs), Effect.result);
          expect(payloads).toEqual([owned]);
          expect(outcome._tag === "Failure" && outcome.failure._tag).toBe(
            "WorkspaceRestorationIncomplete",
          );
          expect(yield* host.readFileString(foreign)).toBe("external");
        }),
      ),
  );

  it.effect.each(["unchanged", "foreign child", "replacement"] as const)(
    "an exclusive directory publication preserves concurrent state during rollback: %s",
    (change) =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const root = yield* fs.realPath(tempDir);
          const dir = nodePath.join(root, "publication");
          const child = nodePath.join(dir, "external.txt");
          let reached = false;
          let replacement: number | undefined;
          const outcome = yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [],
            transition: createWorkspaceDirectories({
              nativeRoot: root,
              workspaceDir,
              target: dir,
              prepare: protectSelectedWorkspaceEntry,
              record: (identity) =>
                Effect.gen(function* () {
                  reached = true;
                  if (change === "replacement") {
                    nodeFs.renameSync(dir, dir + ".ours");
                    nodeFs.mkdirSync(dir);
                    replacement = nodeFs.lstatSync(dir).ino;
                  }
                  if (change === "foreign child") nodeFs.writeFileSync(child, "other writer");
                  yield* recordCreatedDirectory(identity);
                }),
            }).pipe(
              Effect.andThen(
                Effect.fail(new StepFailure({ category: "internal", detail: "forced rollback" })),
              ),
            ),
            validate: () => Effect.void,
          }).pipe(Effect.result);
          expect(reached).toBe(true);
          expect(outcome._tag).toBe("Failure");
          expect(yield* fs.exists(dir)).toBe(change !== "unchanged");
          if (change === "foreign child")
            expect(yield* fs.readFileString(child)).toBe("other writer");
          if (change === "replacement") {
            expect(nodeFs.lstatSync(dir).ino).toBe(replacement);
            expect(yield* fs.readDirectory(dir)).toEqual([]);
          }
        }),
      ),
  );

  it.effect.each(["current", "retargeted", "foreign port", "after mkdir"] as const)(
    "the native directory journal confirms its selected entry before and after mkdir: %s",
    (mode) =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const root = nodeFs.realpathSync(tempDir);
          const native = nodePath.join(root, "native");
          const parent = nodePath.join(native, "parent");
          const target = nodePath.join(parent, "directory");
          const outside = nodePath.join(root, "external");
          yield* fs.makeDirectory(parent, { recursive: true });
          yield* fs.makeDirectory(outside);
          let watching = false;
          let prepared = false;
          let created = 0;
          let selects = 0;
          let admits = 0;
          const trace = Tracer.make({
            span(options) {
              if (watching && options.name === "axm.native.select-claim") selects++;
              if (watching && options.name === "axm.native.admit-claim") admits++;
              return new Tracer.NativeSpan(options);
            },
          });
          const counted = FileSystem.make({
            ...fs,
            makeDirectory: (file, options) =>
              fs.makeDirectory(file, options).pipe(
                Effect.tap(() =>
                  Effect.gen(function* () {
                    if (file !== target) return;
                    created++;
                    if (mode === "after mkdir") {
                      yield* fs.rename(target, target + "-original");
                      yield* fs.symlink(outside, target);
                    }
                  }),
                ),
              ),
          });
          const source = mode === "foreign port" ? FileSystem.make({ ...counted }) : counted;
          const recorded: string[] = [];
          const result = yield* runWorkspaceTransaction({
            workspaceDir: nodePath.join(root, ".axm"),
            targets: [],
            transition: createWorkspaceDirectories({
              nativeRoot: native,
              workspaceDir: nodePath.join(root, ".axm"),
              target,
              prepare: (entry, selected) =>
                Effect.gen(function* () {
                  prepared = true;
                  if (mode === "retargeted") {
                    yield* fs.rename(parent, parent + "-original");
                    yield* fs.symlink(outside, parent);
                  }
                  watching = true;
                  yield* protectSelectedWorkspaceEntry(entry, selected).pipe(
                    Effect.ensuring(
                      Effect.sync(() => {
                        watching = false;
                      }),
                    ),
                  );
                }),
              record: (identity) =>
                Effect.sync(() => {
                  recorded.push(identity.physicalPath);
                }),
            }).pipe(Effect.provideService(FileSystem.FileSystem, source), Effect.result),
            validate: () => Effect.void,
          }).pipe(Effect.provideService(FileSystem.FileSystem, counted), Effect.withTracer(trace));
          expect(prepared).toBe(true);
          expect(selects).toBe(mode === "foreign port" ? 1 : 0);
          expect(admits).toBe(1);
          expect(created).toBe(mode === "retargeted" ? 0 : 1);
          if (mode === "retargeted" || mode === "after mkdir") {
            expect(result._tag).toBe("Failure");
            expect(recorded).toEqual([]);
            expect(yield* fs.readDirectory(outside)).toEqual([]);
          } else {
            expect(result._tag).toBe("Success");
            expect(recorded).toEqual([target]);
            expect((yield* fs.lstat(target)).type).toBe("Directory");
          }
        }),
      ),
  );

  it.effect("rechecks a held target after claiming it and refuses a newly nested workspace", () =>
    withContext(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = nodeFs.realpathSync(tempDir);
        const folder = nodePath.join(root, "agent_extensions", "demo");
        const target = nodePath.join(folder, "content.txt");
        const marker = nodePath.join(folder, "axm.json");
        const reads: string[] = [];
        const counted = {
          ...fs,
          exists: (file: string) =>
            Effect.suspend(() => {
              if (file === marker) reads.push(file);
              return fs.exists(file);
            }),
        };
        yield* runWorkspaceTransaction({
          workspaceDir: nodePath.join(root, ".axm"),
          targets: [target],
          transition: Effect.gen(function* () {
            const before = reads.length;
            yield* protectWorkspacePath(target);
            expect(reads.length - before).toBe(1);
            yield* fs.writeFileString(marker, "{}");
            const refusal = yield* protectWorkspacePath(target).pipe(Effect.flip);
            expect(refusal.cause).toMatchObject({ reason: "workspace-conflict" });
            expect(reads.length - before).toBe(2);
          }),
          validate: () => Effect.void,
        }).pipe(Effect.provideService(FileSystem.FileSystem, counted));
        expect(yield* fs.readFileString(target)).toBe("before\n");
        expect(yield* fs.readFileString(marker)).toBe("{}");
      }),
    ),
  );

  it.effect.each(["initial", "repeated"] as const)(
    "the %s rollback claim inspects a native link substituted after admitting an ordinary file without opening its referent",
    (claim) =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const root = nodeFs.realpathSync(tempDir);
          const target = nodePath.join(root, "agent_extensions", "demo", "content.txt");
          const foreign = yield* fs.makeTempFileScoped();
          yield* fs.writeFileString(foreign, "outside the workspace");
          const statuses: string[] = [];
          const opened: string[] = [];
          let armed = false;
          let replaced = false;
          const checked = FileSystem.make({
            ...fs,
            lstat: (file) =>
              fs.lstat(file).pipe(
                Effect.tap((info) =>
                  Effect.gen(function* () {
                    if (!armed || file !== target) return;
                    const active = yield* Effect.option(Effect.currentSpan);
                    if (Option.isSome(active)) statuses.push(active.value.name + ":" + info.type);
                  }),
                ),
              ),
            readFile: (file) =>
              fs.readFile(file).pipe(
                Effect.tap((bytes) =>
                  Effect.sync(() => {
                    if (armed && (file === target || file === foreign))
                      opened.push(new TextDecoder().decode(bytes));
                  }),
                ),
              ),
          });
          const trace = Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options);
              const end = span.end.bind(span);
              span.end = (time, exit) => {
                end(time, exit);
                if (!armed || replaced || span.name !== "axm.native.admit-claim") return;
                replaced = true;
                nodeFs.unlinkSync(target);
                nodeFs.symlinkSync(foreign, target);
              };
              return span;
            },
          });
          yield* runWorkspaceTransaction({
            workspaceDir,
            targets: claim === "repeated" ? [target] : [],
            transition: Effect.gen(function* () {
              armed = true;
              const result = yield* protectWorkspacePath(target).pipe(Effect.result);
              if (claim === "repeated")
                expect(result).toMatchObject({
                  _tag: "Failure",
                  failure: { cause: "foreign-change" },
                });
              else expect(result._tag).toBe("Success");
            }),
            validate: () => Effect.void,
          }).pipe(Effect.provideService(FileSystem.FileSystem, checked), Effect.withTracer(trace));
          expect(replaced).toBe(true);
          expect(statuses).toContain("axm.native.admit-claim:File");
          const captured =
            claim === "initial"
              ? "axm.publish.capture-rollback-preimage"
              : "axm.publish.recheck-existing-claim";
          expect(statuses).toContain(captured + ":SymbolicLink");
          expect(opened).toEqual([]);
          expect(yield* fs.readLink(target)).toBe(foreign);
          expect(yield* fs.readFileString(foreign)).toBe("outside the workspace");
        }).pipe(Effect.scoped),
      ),
  );

  it.effect(
    "refuses replacement of the protected entry while its rollback preimage is being selected",
    () =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const root = nodeFs.realpathSync(tempDir);
          const target = nodePath.join(root, "agent_extensions", "demo", "content.txt");
          const replacement = nodePath.join(root, "replacement.txt");
          yield* fs.writeFileString(replacement, "edited!\n");
          let reads = 0;
          const racing = FileSystem.make({
            ...fs,
            readFile: (file) =>
              fs.readFile(file).pipe(
                Effect.tap(() =>
                  Effect.suspend(() => {
                    if (file !== target || reads++ > 0) return Effect.void;
                    return fs.rename(replacement, target);
                  }),
                ),
              ),
          });
          const failure = yield* runWorkspaceTransaction({
            workspaceDir: nodePath.join(root, ".axm"),
            targets: [],
            transition: protectWorkspacePath(target),
            validate: () => Effect.void,
          }).pipe(Effect.provideService(FileSystem.FileSystem, racing), Effect.flip);
          expect(failure).toMatchObject({ step: "inspect-target", cause: "foreign-change" });
          expect(reads).toBe(1);
          expect(yield* fs.readFileString(target)).toBe("edited!\n");
        }),
      ),
  );

  it.effect(
    "separate journal targets capture the current parent route and roll back only the later directory",
    () =>
      withContext(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const parent = nodeFs.realpathSync(canonicalPath);
          const first = nodePath.join(parent, "content.txt");
          const second = nodePath.join(parent, "second.txt");
          const moved = parent + "-moved";
          const receipts: string[] = [];
          const observe = (method: typeof fs.stat, target: string) =>
            Effect.gen(function* () {
              if (target === parent) {
                const span = Option.getOrUndefined(yield* Effect.currentSpan.pipe(Effect.option));
                if (span?.name === "axm.publish.capture-ancestor-route")
                  receipts.push(String(span.attributes.get("axm.native.workspace-entry")));
              }
              return yield* method(target);
            });
          const port = FileSystem.make({
            ...fs,
            stat: (target) => observe(fs.stat, target),
            lstat: (target) => observe(fs.lstat, target),
          });
          yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [],
            claimDefaultTargets: false,
            transition: Effect.gen(function* () {
              yield* withWorkspaceClosure("first")(protectWorkspacePath(first));
              yield* settleWorkspaceClosure("first");
              yield* fs.rename(parent, moved);
              yield* fs.makeDirectory(parent);
              yield* fs.writeFileString(second, "foreign owner");
              yield* withWorkspaceClosure("second")(
                Effect.gen(function* () {
                  yield* protectWorkspacePath(second);
                  yield* fs.writeFileString(second, "our change");
                  yield* recordFootprint({ path: second, change: "modified" });
                }),
              );
              yield* rollbackWorkspaceClosure("second");
            }),
            validate: () => Effect.void,
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, port),
            Effect.withTracerEnabled(true),
          );
          expect(receipts).toEqual([
            "agent_extensions/demo/content.txt",
            "agent_extensions/demo/second.txt",
          ]);
          expect(yield* fs.readFileString(second)).toBe("foreign owner");
          expect(yield* fs.readFileString(nodePath.join(moved, "content.txt"))).toBe("before\n");
        }),
      ),
  );

  it.effect("rolls back when postcondition validation fails", () =>
    withContext(
      runWorkspaceTransaction({
        workspaceDir,
        targets: [settingsPath],
        transition: Effect.sync(() =>
          nodeFs.writeFileSync(settingsPath, '{"changed":true}\n'),
        ).pipe(Effect.andThen(recordFootprint({ path: settingsPath, change: "modified" }))),
        validate: () =>
          Effect.fail(new StepFailure({ category: "validation", detail: "postcondition invalid" })),
      }).pipe(
        Effect.flip,
        Effect.tap((error) =>
          Effect.sync(() => {
            expect(detailOf(error)).toBe("postcondition invalid");
            expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe('{"future":{"value":1}}\n');
          }),
        ),
      ),
    ),
  );

  it.effect("rolls back prior nested targets when a later nested target fails", () => {
    const laterTarget = nodePath.join(workspaceDir, "later.json");
    return withContext(
      runWorkspaceTransaction({
        workspaceDir,
        targets: [settingsPath],
        transition: Effect.gen(function* () {
          yield* Effect.sync(() => nodeFs.writeFileSync(settingsPath, '{"changed":true}\n')).pipe(
            Effect.andThen(recordFootprint({ path: settingsPath, change: "modified" })),
          );
          yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [canonicalPath],
            transition: Effect.sync(() =>
              nodeFs.writeFileSync(nodePath.join(canonicalPath, "content.txt"), "after\n"),
            ).pipe(Effect.andThen(recordFootprint({ path: canonicalPath, change: "modified" }))),
            validate: () => Effect.void,
          });
          return yield* runWorkspaceTransaction({
            workspaceDir,
            targets: [laterTarget],
            transition: Effect.sync(() => nodeFs.writeFileSync(laterTarget, "created\n")).pipe(
              Effect.andThen(recordFootprint({ path: laterTarget, change: "created" })),
              Effect.andThen(
                Effect.fail(
                  new StepFailure({
                    category: "internal",
                    detail: "injected later-target failure",
                  }),
                ),
              ),
            ),
            validate: () => Effect.void,
          });
        }),
        validate: () => Effect.void,
      }).pipe(
        Effect.flip,
        Effect.tap((error) =>
          Effect.sync(() => {
            expect(detailOf(error)).toBe("injected later-target failure");
            expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe('{"future":{"value":1}}\n');
            expect(nodeFs.readFileSync(nodePath.join(canonicalPath, "content.txt"), "utf8")).toBe(
              "before\n",
            );
            expect(nodeFs.existsSync(laterTarget)).toBe(false);
          }),
        ),
      ),
    );
  });

  it.live("stops a compromised mutation without restoring over the successor", () => {
    const lockPath = nodePath.join(workspaceDir, "tmp", "workspace-transition.lock");
    let continued = false;
    let snapshotDir: string | undefined;
    return withContext(
      Effect.scoped(
        Effect.gen(function* () {
          // The invocation-level hold, with fast staleness so compromise
          // detection is prompt enough for a deterministic test. The
          // transaction runs in the same scope, so it reuses this hold.
          const lock = yield* makeWorkspaceTransitionLock;
          const contention = yield* lock.acquire({
            workspaceDir: nodePath.resolve(workspaceDir),
            holder: { command: "update", pid: process.pid },
            timingMillis: { stale: 2000, update: 1000 },
          });
          expect(Option.isNone(contention)).toBe(true);
          const failure = yield* runWorkspaceTransactionInScope({
            claimDefaultTargets: false,
            targets: [settingsPath],
            transition: Effect.gen(function* () {
              yield* Effect.sync(() => {
                nodeFs.writeFileSync(settingsPath, '{"changed":true}\n');
                // A successor reclaims the stale hold mid-mutation, carrying
                // a distinct mtime as any real post-staleness reclaim would.
                nodeFs.rmSync(lockPath, { recursive: true, force: true });
                nodeFs.mkdirSync(lockPath, { recursive: true });
                const reclaimedAt = new Date(Date.now() + 60_000);
                nodeFs.utimesSync(lockPath, reclaimedAt, reclaimedAt);
              });
              // The compromise race interrupts this wait; nothing after it
              // may run once ownership is lost.
              yield* Effect.sleep("30 seconds");
              continued = true;
            }),
            validate: () => Effect.void,
          }).pipe(Effect.provide(scopeFor(workspaceDir, lock)), Effect.flip);
          expect(failure._tag).toBe("WorkspaceRestorationIncomplete");
          if (failure._tag !== "WorkspaceRestorationIncomplete") return;
          snapshotDir = failure.snapshotDir;
          expect(continued).toBe(false);
          const restoration: unknown = failure.restorationCause;
          expect(
            typeof restoration === "object" &&
              restoration !== null &&
              "_tag" in restoration &&
              restoration._tag === "WorkspaceTransitionCompromised",
          ).toBe(true);
          // No split-brain writes: the mutation stopped where it was, and
          // restoration was not attempted over the successor's workspace.
          expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe('{"changed":true}\n');
          expect(failure.retained).toEqual([nodePath.join("axm.json")]);
          // The pre-change snapshot is preserved for manual recovery.
          expect(snapshotDir).toBeDefined();
          if (snapshotDir !== undefined) {
            expect(nodeFs.readFileSync(nodePath.join(snapshotDir, "0.snap"), "utf8")).toBe(
              '{"future":{"value":1}}\n',
            );
          }
        }),
      ).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            if (snapshotDir !== undefined) {
              nodeFs.rmSync(snapshotDir, { recursive: true, force: true });
            }
          }),
        ),
      ),
    );
  });

  // Restoration must stage before it publishes: a restore that removes the
  // target and then fails to copy has destroyed the only durable copy of the
  // failure-time state. A failed staging leaves the target exactly as the
  // failure left it.
  it.effect("a failed restoration copy leaves the target as the failure left it", () => {
    const restoreCopyFailingServices = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const real = yield* FileSystem.FileSystem;
        return {
          ...real,
          copy: (...args: Parameters<FileSystem.FileSystem["copy"]>) =>
            // The restore direction copies out of the OS-temporary snapshot
            // store; the snapshot direction copies into it.
            args[0].includes("axm-rollback-")
              ? Effect.fail(
                  PlatformError.badArgument({
                    module: "FileSystem",
                    method: "copy",
                    description: "injected restoration copy failure",
                  }),
                )
              : real.copy(...args),
        };
      }),
    ).pipe(Layer.provideMerge(NativePlatformTest));
    let snapshotDir: string | undefined;
    return runWorkspaceTransaction({
      workspaceDir,
      targets: [settingsPath],
      transition: Effect.sync(() => {
        // An atomic native writer replaced the original entry, so rollback
        // must stage its copied preimage instead of restoring in place.
        const replacement = `${settingsPath}.replacement`;
        nodeFs.writeFileSync(replacement, '{"changed":true}\n');
        nodeFs.renameSync(replacement, settingsPath);
      })
        .pipe(Effect.andThen(recordFootprint({ path: settingsPath, change: "modified" })))
        .pipe(
          Effect.andThen(
            Effect.fail(
              new StepFailure({ category: "internal", detail: "injected transition failure" }),
            ),
          ),
        ),
      validate: () => Effect.void,
    }).pipe(
      Effect.flip,
      Effect.tap((error) =>
        Effect.sync(() => {
          expect(error._tag).toBe("WorkspaceRestorationIncomplete");
          if (error._tag !== "WorkspaceRestorationIncomplete") return;
          snapshotDir = error.snapshotDir;
          // The target keeps the failure-time state: staging failed before
          // publication, so the mutated bytes were never destroyed.
          expect(nodeFs.existsSync(settingsPath)).toBe(true);
          expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe('{"changed":true}\n');
          // No staging residue survives beside the target.
          const siblings = nodeFs.readdirSync(nodePath.dirname(settingsPath));
          expect(siblings.filter((name) => name.startsWith("axm.json.tmp."))).toEqual([]);
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          if (snapshotDir !== undefined) {
            nodeFs.rmSync(snapshotDir, { recursive: true, force: true });
          }
        }),
      ),
      Effect.provide(restoreCopyFailingServices),
    );
  });

  // A file target is republished with one atomic rename: no interleaving of
  // operations may leave the authoritative path absent or partially written,
  // because abrupt termination can strike between any two of them.
  it.effect("file restoration publishes atomically without removing the target first", () => {
    const removed: Array<string> = [];
    const recordingServices = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const real = yield* FileSystem.FileSystem;
        return {
          ...real,
          remove: (...args: Parameters<FileSystem.FileSystem["remove"]>) =>
            Effect.sync(() => {
              removed.push(args[0]);
            }).pipe(Effect.andThen(real.remove(...args))),
        };
      }),
    ).pipe(Layer.provideMerge(NativePlatformTest));
    return runWorkspaceTransaction({
      workspaceDir,
      targets: [settingsPath],
      transition: Effect.sync(() => nodeFs.writeFileSync(settingsPath, '{"changed":true}\n'))
        .pipe(Effect.andThen(recordFootprint({ path: settingsPath, change: "modified" })))
        .pipe(
          Effect.andThen(
            Effect.fail(
              new StepFailure({ category: "internal", detail: "injected transition failure" }),
            ),
          ),
        ),
      validate: () => Effect.void,
    }).pipe(
      Effect.flip,
      Effect.tap((error) =>
        Effect.sync(() => {
          expect(detailOf(error)).toBe("injected transition failure");
          expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe('{"future":{"value":1}}\n');
          // The authoritative path itself was never removed; only owned
          // `.tmp.` siblings and the snapshot store may be.
          expect(removed.filter((path) => path === settingsPath)).toEqual([]);
        }),
      ),
      Effect.provide(recordingServices),
    );
  });

  it.effect("releases workspace admission when cancellation arrives at diagnostic admission", () =>
    withContext(
      Effect.gen(function* () {
        const executed = yield* Ref.make(0);
        const transition = runWorkspaceTransactionInScope({
          claimDefaultTargets: false,
          targets: [settingsPath],
          transition: Ref.update(executed, (value) => value + 1),
          validate: () => Effect.void,
        });
        const pending = yield* Effect.withFiber((fiber) =>
          transition.pipe(
            Effect.withTracer(
              Tracer.make({
                span(options) {
                  const span = new Tracer.NativeSpan(options);
                  const end = span.end.bind(span);
                  span.end = (time, exit) => {
                    end(time, exit);
                    if (span.name === "axm.wait.workspace-admission") fiber.interruptUnsafe();
                  };
                  return span;
                },
              }),
            ),
          ),
        ).pipe(Effect.forkChild);
        expect(Exit.hasInterrupts(yield* Fiber.await(pending))).toBe(true);
        expect(yield* Ref.get(executed)).toBe(0);
        yield* transition;
        expect(yield* Ref.get(executed)).toBe(1);
        expect(nodeFs.readFileSync(settingsPath, "utf8")).toBe('{"future":{"value":1}}\n');
      }).pipe(Effect.provide(scopeFor(workspaceDir))),
    ),
  );

  it.effect("serializes concurrent transitions for one workspace", () =>
    withContext(
      Effect.gen(function* () {
        const active = yield* Ref.make(0);
        const maximum = yield* Ref.make(0);
        // Both transitions share one scope: its admission permit serializes
        // them before either reaches the process lock.
        const transition = runWorkspaceTransactionInScope({
          claimDefaultTargets: false,
          targets: [settingsPath],
          transition: Effect.gen(function* () {
            const current = yield* Ref.updateAndGet(active, (value) => value + 1);
            yield* Ref.update(maximum, (value) => Math.max(value, current));
            yield* Effect.yieldNow;
            yield* Ref.update(active, (value) => value - 1);
          }),
          validate: () => Effect.void,
        });
        yield* Effect.all([transition, transition], { concurrency: "unbounded" });
        expect(yield* Ref.get(maximum)).toBe(1);
      }).pipe(Effect.provide(scopeFor(workspaceDir))),
    ),
  );
});

it.effect.each(["absent", "existing alias", "introduced alias"] as const)(
  "transition admission checks scratch only under a present parent and still refuses its replacement: %s",
  (mode) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const root = yield* host.makeTempDirectoryScoped().pipe(Effect.flatMap(host.realPath));
      const runtime = nodePath.join(root, ".axm"),
        scratch = nodePath.join(runtime, "tmp");
      const other = yield* host.makeTempDirectoryScoped().pipe(Effect.flatMap(host.realPath));
      const installAlias = host
        .makeDirectory(runtime)
        .pipe(Effect.andThen(host.symlink(other, scratch)));
      if (mode === "existing alias") yield* installAlias;
      let scratchLookups = 0,
        admissions = 0;
      const observed = FileSystem.make({
        ...host,
        lstat: (file) =>
          Effect.sync(() => {
            if (file === scratch && admissions === 0) scratchLookups++;
          }).pipe(Effect.andThen(host.lstat(file))),
      });
      const actual = yield* makeWorkspaceTransitionLock;
      const lock: WorkspaceTransitionLock = {
        ...actual,
        acquire: (args) =>
          Effect.gen(function* () {
            admissions++;
            if (mode === "introduced alias")
              yield* installAlias.pipe(
                Effect.mapError(
                  (cause) =>
                    new TransitionLockError({ path: scratch, step: "create-scratch", cause }),
                ),
              );
            return yield* actual.acquire(args);
          }),
      };
      const attempt = yield* Effect.scoped(
        Effect.gen(function* () {
          return yield* (yield* WorkspaceTransactionScope).acquire({ command: "fixture" });
        }),
      ).pipe(
        Effect.provide(scopeFor(runtime, lock)),
        Effect.provideService(FileSystem.FileSystem, observed),
        Effect.result,
      );
      expect(attempt._tag).toBe(mode === "absent" ? "Success" : "Failure");
      expect(admissions).toBe(mode === "existing alias" ? 0 : 1);
      if (mode !== "existing alias") expect(scratchLookups).toBe(0);
      expect(yield* host.readDirectory(other)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
