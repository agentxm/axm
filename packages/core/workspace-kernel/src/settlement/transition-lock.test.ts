import { NativePlatformTest, withDetailedWork } from "../locations/testing.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Tracer from "effect/Tracer";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as PlatformError from "effect/PlatformError";

import { makeWorkspaceTransactionScope } from "./live.js";
import { makeWorkspaceTransitionLock } from "./transition-lock.js";

let tempDir: string;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-transition-lock-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const services = NativePlatformTest;

describe("workspace transition lock", () => {
  it.effect.each(["runtime", "scratch", "runtime returning inside"] as const)(
    "refuses a redirected %s at admission after the workspace was selected",
    (redirected) =>
      Effect.gen(function* () {
        const root = fs.realpathSync(fs.mkdtempSync(path.join(tempDir, "workspace-")));
        const outside = fs.realpathSync(fs.mkdtempSync(path.join(tempDir, "outside-")));
        const runtime = path.join(root, ".axm");
        const scratch = path.join(runtime, "tmp");
        fs.mkdirSync(scratch, { recursive: true });
        const host = yield* FileSystem.FileSystem;
        const scratchLookups: string[] = [];
        const created: string[] = [];
        const observed: FileSystem.FileSystem = {
          ...host,
          exists: (name) =>
            Effect.suspend(() => {
              if (name === scratch) scratchLookups.push(name);
              return host.exists(name);
            }),
          makeDirectory: (name, options) =>
            Effect.suspend(() => {
              created.push(name);
              return host.makeDirectory(name, options);
            }),
        };
        const transaction = yield* makeWorkspaceTransactionScope({
          workspaceDir: runtime,
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
          nativeRoot: root,
        }).pipe(Effect.provideService(FileSystem.FileSystem, observed));
        const selected = redirected === "scratch" ? scratch : runtime;
        fs.renameSync(selected, selected + "-original");
        fs.symlinkSync(outside, selected);
        if (redirected === "runtime returning inside") {
          fs.mkdirSync(path.join(root, "foreign-scratch"));
          fs.symlinkSync(path.join(root, "foreign-scratch"), path.join(outside, "tmp"));
        }
        const failure = yield* Effect.flip(Effect.scoped(transaction.acquire({ command: "sync" })));
        expect(created).toEqual([]);
        if (redirected !== "scratch") expect(scratchLookups).toEqual([]);
        expect(failure).toMatchObject({
          _tag: "WorkspaceDirectoryError",
          path: selected,
          step: "inspect",
          cause: { reason: "escape" },
        });
        expect(fs.readlinkSync(selected)).toBe(outside);
        expect(fs.readdirSync(outside)).toEqual(
          redirected === "runtime returning inside" ? ["tmp"] : [],
        );
        if (redirected === "runtime returning inside")
          expect(fs.readdirSync(path.join(root, "foreign-scratch"))).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(services)),
  );

  it.live.each([true, false])(
    "C-20: holder metadata preserves ownership through the first refresh (tracing=%s)",
    (tracing) =>
      Effect.gen(function* () {
        const spans: Tracer.NativeSpan[] = [];
        const tracer = Tracer.make({
          span(options) {
            const span = new Tracer.NativeSpan(options);
            spans.push(span);
            return span;
          },
        });
        const workspaceDir = path.join(tempDir, ".axm");
        const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
        const lock = yield* makeWorkspaceTransitionLock;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const contention = yield* lock.acquire({
              workspaceDir,
              holder: { command: "install", pid: process.pid },
              timingMillis: { stale: 2000, update: 1000 },
            });
            expect(Option.isNone(contention)).toBe(true);
            const held = Option.getOrUndefined(yield* lock.held(path.resolve(workspaceDir)));
            expect(held).toBeDefined();
            const holder = fs.readFileSync(path.join(lockPath, "holder.json"), "utf8");
            const acquiredMtime = fs.statSync(lockPath).mtimeMs;
            // Poll only the independent host oracle; product heartbeat timing is unchanged.
            yield* Effect.gen(function* () {
              while (fs.statSync(lockPath).mtimeMs === acquiredMtime) {
                yield* Effect.sleep("25 millis");
              }
            }).pipe(Effect.timeout("4 seconds"));
            expect(fs.readFileSync(path.join(lockPath, "holder.json"), "utf8")).toBe(holder);
            if (held?.isCompromised()) return yield* held.compromised;
          }),
        ).pipe(withDetailedWork(tracer), Effect.withTracerEnabled(tracing));
        expect(fs.existsSync(lockPath)).toBe(false);
        const heartbeat = spans.filter(
          (span) =>
            span.name === "axm.native.lock-io" &&
            span.attributes.get("axm.native.phase") === "heartbeat",
        );
        if (tracing) {
          expect(heartbeat.map((span) => span.attributes.get("axm.native.operation"))).toEqual([
            "stat",
            "utimes",
          ]);
          expect(
            heartbeat.every(
              (span) => span.status._tag === "Ended" && span.status.exit._tag === "Success",
            ),
          ).toBe(true);
          expect(heartbeat.every((span) => span.attributes.get("axm.work.executed") === 1)).toBe(
            true,
          );
          const acquired = spans.find((span) => span.name === "axm.native.lock-acquire");
          expect(
            heartbeat.every(
              (span) => Option.isSome(span.parent) && span.parent.value.spanId === acquired?.spanId,
            ),
          ).toBe(true);
        } else {
          expect(spans).toEqual([]);
        }
      }).pipe(Effect.provide(services)),
    { timeout: 7000 },
  );

  it.live(
    "C-20: a contender waits with a visible reason and times out with the holder reference",
    () =>
      Effect.gen(function* () {
        const workspaceDir = path.join(tempDir, ".axm");
        const lock = yield* makeWorkspaceTransitionLock;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const first = yield* lock.acquire({
              workspaceDir,
              holder: { command: "install", pid: 1234 },
            });
            expect(Option.isNone(first)).toBe(true);
            // A contender with its own lock instance, as a separate process would have.
            const contender = yield* makeWorkspaceTransitionLock;
            const contention = yield* Effect.scoped(
              contender.acquire({
                workspaceDir,
                holder: { command: "update", pid: process.pid },
                waitBoundMillis: 600,
              }),
            );
            expect(Option.isSome(contention)).toBe(true);
            if (Option.isSome(contention)) {
              expect(Option.getOrUndefined(contention.value.holder)?.command).toBe("install");
            }
          }),
        );
      }).pipe(Effect.provide(services)),
  );

  // Between the library's grant and AXM's holder stamp the metadata is empty.
  // A contender must treat that window as held, not as reclaimable.
  it.effect("an unstamped holder with empty metadata remains contended and unknown", () =>
    Effect.gen(function* () {
      const real = yield* FileSystem.FileSystem;
      const workspaceDir = path.join(tempDir, ".axm");
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      const holderPath = path.join(lockPath, "holder.json");
      const stamping = yield* Deferred.make<void>();
      const stamp = yield* Deferred.make<void>();
      const acquired = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const ownerLock = yield* makeWorkspaceTransitionLock;
      const contenderLock = yield* makeWorkspaceTransitionLock;
      const owner = yield* Effect.scoped(
        ownerLock
          .acquire({
            workspaceDir,
            holder: { command: "owner", pid: process.pid },
          })
          .pipe(
            Effect.andThen(Deferred.succeed(acquired, undefined)),
            Effect.andThen(Deferred.await(release)),
            Effect.provideService(FileSystem.FileSystem, {
              ...real,
              writeFileString: (target, data, options) =>
                Effect.gen(function* () {
                  if (target === holderPath) {
                    // Pause between the library's empty placeholder and AXM's stamp.
                    yield* Deferred.succeed(stamping, undefined);
                    yield* Deferred.await(stamp);
                  }
                  return yield* real.writeFileString(target, data, options);
                }),
            }),
          ),
      ).pipe(Effect.forkChild);
      yield* Effect.gen(function* () {
        yield* Deferred.await(stamping);
        const result = yield* Effect.scoped(
          contenderLock.acquire({
            workspaceDir,
            holder: { command: "contender", pid: process.pid },
            waitBoundMillis: 0,
          }),
        ).pipe(Effect.exit);
        const retained = yield* real.readFileString(holderPath);
        yield* Deferred.succeed(stamp, undefined);
        yield* Deferred.await(acquired);
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(owner);
        expect(Exit.isSuccess(result)).toBe(true);
        if (Exit.isSuccess(result)) {
          expect(Option.isSome(result.value)).toBe(true);
          if (Option.isSome(result.value))
            expect(Option.isNone(result.value.value.holder)).toBe(true);
        }
        expect(retained).toBe("");
      }).pipe(
        Effect.ensuring(
          Deferred.succeed(stamp, undefined).pipe(
            Effect.andThen(Deferred.succeed(release, undefined)),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(services)),
  );

  // Residual cleanup requires an exact owner-token match: absent metadata is
  // indistinguishable from a successor that reclaimed the stale hold but has
  // not yet written its holder file.
  it.effect(
    "C-20: release never removes another invocation's lock left without holder metadata",
    () =>
      Effect.gen(function* () {
        const workspaceDir = path.join(tempDir, ".axm");
        const lock = yield* makeWorkspaceTransitionLock;
        const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
        yield* Effect.scoped(
          Effect.gen(function* () {
            const contention = yield* lock.acquire({
              workspaceDir,
              holder: { command: "install", pid: process.pid },
            });
            expect(Option.isNone(contention)).toBe(true);
            // The successor window: another process reclaimed this hold as
            // stale and acquired its own lock, but has not yet written its
            // holder metadata. Absent metadata is indistinguishable from
            // that window and is never license to remove the lock.
            fs.rmSync(lockPath, { recursive: true, force: true });
            fs.mkdirSync(lockPath, { recursive: true });
          }),
        );
        expect(fs.existsSync(lockPath)).toBe(true);
      }).pipe(Effect.provide(services)),
  );

  // A process id can recur across reboots and containers; only a distinct
  // per-acquisition token proves ownership.
  it.effect("C-20: each acquisition records a distinct owner token in the holder metadata", () =>
    Effect.gen(function* () {
      const workspaceDir = path.join(tempDir, ".axm");
      const lock = yield* makeWorkspaceTransitionLock;
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      const holderToken = (): string | undefined => {
        const parsed: unknown = JSON.parse(
          fs.readFileSync(path.join(lockPath, "holder.json"), "utf8"),
        );
        return typeof parsed === "object" &&
          parsed !== null &&
          "token" in parsed &&
          typeof parsed.token === "string"
          ? parsed.token
          : undefined;
      };
      const acquireOnce = Effect.scoped(
        lock
          .acquire({ workspaceDir, holder: { command: "update", pid: process.pid } })
          .pipe(Effect.map(holderToken)),
      );
      const first = yield* acquireOnce;
      const second = yield* acquireOnce;
      expect(first).toBeDefined();
      expect(second).not.toBe(first);
    }).pipe(Effect.provide(services)),
  );

  // Compromise is a typed signal, never a silent event: once proper-lockfile
  // cannot confirm ownership, the held-transition view fails its compromise
  // effect so the owning mutation can stop — and release never removes the
  // successor's lock.
  it.live("C-20: compromise fails the held signal and release preserves the successor", () =>
    Effect.gen(function* () {
      const workspaceDir = path.join(tempDir, ".axm");
      const lock = yield* makeWorkspaceTransitionLock;
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      yield* Effect.scoped(
        Effect.gen(function* () {
          const contention = yield* lock.acquire({
            workspaceDir,
            holder: { command: "update", pid: process.pid },
            timingMillis: { stale: 2000, update: 1000 },
          });
          expect(Option.isNone(contention)).toBe(true);
          const held = Option.getOrUndefined(yield* lock.held(path.resolve(workspaceDir)));
          expect(held).toBeDefined();
          if (held === undefined) return;
          expect(held.isCompromised()).toBe(false);
          // A successor reclaims the stale hold and stamps its own holder.
          // The recreated directory carries a distinct mtime, as any real
          // reclaim after the staleness window would.
          fs.rmSync(lockPath, { recursive: true, force: true });
          fs.mkdirSync(lockPath, { recursive: true });
          fs.writeFileSync(
            path.join(lockPath, "holder.json"),
            JSON.stringify({ command: "successor", pid: 4321, token: "s".repeat(32) }),
          );
          const reclaimedAt = new Date(Date.now() + 60_000);
          fs.utimesSync(lockPath, reclaimedAt, reclaimedAt);
          const failure = yield* Effect.raceFirst(
            Effect.flip(held.compromised),
            Effect.sleep("10 seconds").pipe(
              Effect.andThen(Effect.die(new Error("compromise did not fire"))),
            ),
          );
          expect(failure._tag).toBe("WorkspaceTransitionCompromised");
          expect(held.isCompromised()).toBe(true);
        }),
      );
      const residual = JSON.parse(fs.readFileSync(path.join(lockPath, "holder.json"), "utf8")) as {
        command: string;
      };
      expect(residual.command).toBe("successor");
    }).pipe(Effect.provide(services)),
  );

  // Holder metadata is the only ownership evidence an acquisition has.
  // Failing to record it must fail the acquisition safely: release the hold
  // rather than hold anonymously, leaving nothing for a contender to wait on.
  it.effect("C-20: a failed holder write releases the acquisition and fails typed", () =>
    Effect.gen(function* () {
      const workspaceDir = path.join(tempDir, ".axm");
      const lock = yield* makeWorkspaceTransitionLock;
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      const failure = yield* Effect.scoped(
        lock.acquire({
          workspaceDir,
          holder: { command: "update", pid: process.pid },
        }),
      ).pipe(Effect.flip);
      expect(failure._tag).toBe("TransitionLockError");
      if (failure._tag === "TransitionLockError") {
        expect(failure.step).toBe("record-holder");
        expect(failure.path).toBe(lockPath);
      }
      expect(fs.existsSync(lockPath)).toBe(false);
      expect(Option.isSome(yield* lock.held(path.resolve(workspaceDir)))).toBe(false);
    }).pipe(Effect.provide(holderWriteFailingServices)),
  );

  // The gap between the lock library granting the hold and the release
  // finalizer registering must not be interruptible: an interrupt landing
  // there would leave a lock nobody releases until staleness.
  it.live("C-20: interruption during acquisition never leaks the lock", () =>
    Effect.gen(function* () {
      const workspaceDir = path.join(tempDir, ".axm");
      const lock = yield* makeWorkspaceTransitionLock;
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      const reachedHolderWrite = yield* Deferred.make<void>();
      const finishHolderWrite = yield* Deferred.make<void>();
      // Hold the native write until interruption has been requested.
      const gatedServices = Layer.effect(
        FileSystem.FileSystem,
        Effect.gen(function* () {
          const real = yield* FileSystem.FileSystem;
          return {
            ...real,
            writeFileString: (...args: Parameters<FileSystem.FileSystem["writeFileString"]>) =>
              args[0].endsWith("holder.json")
                ? Deferred.succeed(reachedHolderWrite, void 0).pipe(
                    Effect.andThen(Deferred.await(finishHolderWrite)),
                    Effect.andThen(real.writeFileString(...args)),
                  )
                : real.writeFileString(...args),
          };
        }),
      ).pipe(Layer.provideMerge(NativePlatformTest));
      const fiber = yield* Effect.forkChild(
        Effect.scoped(
          lock
            .acquire({
              workspaceDir,
              holder: { command: "update", pid: process.pid },
            })
            .pipe(Effect.andThen(Effect.never)),
        ).pipe(Effect.provide(gatedServices)),
      );
      yield* Deferred.await(reachedHolderWrite);
      const interrupting = yield* Effect.forkChild(Fiber.interrupt(fiber), {
        startImmediately: true,
      });
      yield* Deferred.succeed(finishHolderWrite, undefined);
      yield* Fiber.join(interrupting);
      expect(Exit.hasInterrupts(yield* Fiber.await(fiber))).toBe(true);
      expect(fs.existsSync(lockPath)).toBe(false);
      expect(Option.isSome(yield* lock.held(path.resolve(workspaceDir)))).toBe(false);
    }).pipe(Effect.provide(services)),
  );

  // The acquisition mask must stay narrow: a contender parked on the bounded
  // wait interrupts promptly and leaves the holder's lock untouched.
  it.live("C-20: a contender's wait is interruptible and leaves the holder's lock intact", () =>
    Effect.gen(function* () {
      const workspaceDir = path.join(tempDir, ".axm");
      const lock = yield* makeWorkspaceTransitionLock;
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      yield* Effect.scoped(
        Effect.gen(function* () {
          const first = yield* lock.acquire({
            workspaceDir,
            holder: { command: "install", pid: process.pid },
          });
          expect(Option.isNone(first)).toBe(true);
          const waiting = yield* Deferred.make<void>();
          const contender = yield* Effect.forkChild(
            Effect.scoped(
              lock.acquire({
                workspaceDir,
                holder: { command: "update", pid: process.pid },
                waitBoundMillis: 30_000,
                onWaiting: () => Deferred.succeed(waiting, void 0),
              }),
            ),
          );
          yield* Deferred.await(waiting);
          const interruptStarted = Date.now();
          yield* Fiber.interrupt(contender);
          expect(Date.now() - interruptStarted).toBeLessThan(2_000);
          const holder = JSON.parse(
            fs.readFileSync(path.join(lockPath, "holder.json"), "utf8"),
          ) as { command: string };
          expect(holder.command).toBe("install");
        }),
      );
    }).pipe(Effect.provide(services)),
  );
});

/** Node services with a FileSystem whose holder.json writes always fail. */
const holderWriteFailingServices = Layer.effect(
  FileSystem.FileSystem,
  Effect.gen(function* () {
    const real = yield* FileSystem.FileSystem;
    return {
      ...real,
      writeFileString: (...args: Parameters<FileSystem.FileSystem["writeFileString"]>) =>
        args[0].endsWith("holder.json")
          ? Effect.fail(
              PlatformError.badArgument({
                module: "FileSystem",
                method: "writeFileString",
                description: "injected holder write failure",
              }),
            )
          : real.writeFileString(...args),
    };
  }),
).pipe(Layer.provideMerge(NativePlatformTest));
