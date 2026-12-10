import { createHash } from "node:crypto";
import { vi } from "vitest";
import { selectedGitTransportFingerprint } from "../acquisition/index.js";
import { NetworkDisabled } from "@agentxm/host-primitives";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Scope from "effect/Scope";

import * as ConfigProvider from "effect/ConfigProvider";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import {
  workspaceQuery,
  verifyWorkspaceRead,
  type WorkspaceOperations,
} from "../workspace-state/index.js";
import { WorkspaceStateTest } from "../workspace-state/testing.js";
import {
  observeGitRemoteRefs,
  sharedAcquisitions,
  type GitRemoteRefs,
} from "./shared-acquisitions.js";

vi.mock("node:crypto", { spy: true });

describe("shared Git remote ref listings", () => {
  const url = "git://git.example.invalid/extensions.git";

  /** Run `use` with the listing operation of one sharing call. */
  const withListing = <A, E>(
    use: (
      list: (
        url: string,
        acquire: Effect.Effect<GitRemoteRefs, string>,
      ) => Effect.Effect<GitRemoteRefs, string>,
    ) => Effect.Effect<A, E, WorkspaceOperations>,
    enterQuery = true,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
            ),
          ),
        );
        const useWorkspace = use((listedUrl, acquire) =>
          observeGitRemoteRefs(listedUrl, root, acquire),
        );
        return yield* (enterQuery ? workspaceQuery(useWorkspace) : useWorkspace).pipe(
          Effect.provide(state),
        );
      }),
    ).pipe(Effect.provide(NativePlatformTest));

  it.effect(
    "parallel and independent selections hash one exact inherited Git transport until the authority or workspace changes",
    () =>
      withListing(() =>
        Effect.gen(function* () {
          vi.stubEnv("GIT_SSH_COMMAND", "fixture-transport-one");
          const start = vi.mocked(createHash).mock.calls.length;
          const [a, b] = yield* Effect.all(
            [selectedGitTransportFingerprint, selectedGitTransportFingerprint],
            { concurrency: 2 },
          );
          expect(a).toBe(b);
          expect(vi.mocked(createHash).mock.calls.length - start).toBe(1);
          vi.stubEnv("GIT_SSH_COMMAND", "fixture-transport-two");
          const rotated = yield* selectedGitTransportFingerprint;
          expect(rotated).not.toBe(a);
          expect(vi.mocked(createHash).mock.calls.length - start).toBe(2);
          expect(yield* verifyWorkspaceRead(selectedGitTransportFingerprint)).toBe(rotated);
          expect(vi.mocked(createHash).mock.calls.length - start).toBe(2);
          vi.stubEnv("GIT_SSH_COMMAND", "fixture-transport-three");
          const next = yield* verifyWorkspaceRead(selectedGitTransportFingerprint);
          expect(next).not.toBe(rotated);
          expect(vi.mocked(createHash).mock.calls.length - start).toBe(3);
          expect(yield* withListing(() => selectedGitTransportFingerprint)).toBe(next);
          expect(vi.mocked(createHash).mock.calls.length - start).toBe(4);
        }).pipe(Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))),
      ),
  );

  it.effect(
    "acquisition between workspace read phases rechecks the inherited transport and shares only the selected fingerprint",
    () =>
      withListing(
        () =>
          Effect.gen(function* () {
            vi.stubEnv("GIT_SSH_COMMAND", "fixture-selected-before-acquire");
            const initial = vi.mocked(createHash).mock.calls.length;
            const prepared = yield* workspaceQuery(selectedGitTransportFingerprint);
            expect(yield* selectedGitTransportFingerprint).toBe(prepared);
            expect(vi.mocked(createHash).mock.calls.length - initial).toBe(1);
            vi.stubEnv("GIT_SSH_COMMAND", "fixture-changed-before-acquire");
            expect(yield* selectedGitTransportFingerprint).not.toBe(prepared);
            expect(vi.mocked(createHash).mock.calls.length - initial).toBe(2);
          }).pipe(Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs()))),
        false,
      ),
  );

  /** A listing that counts its attempts and lists `tags`. */
  const counted = () => {
    let attempts = 0;
    const acquire = (tags: ReadonlyArray<string>) =>
      Effect.sync((): GitRemoteRefs => {
        attempts += 1;
        return { branches: { main: "f".repeat(40) }, tags: [...tags] };
      });
    return { acquire, attempts: () => attempts };
  };

  it.effect("lists each URL separately and ends sharing with the call that provided it", () =>
    Effect.gen(function* () {
      const listing = counted();
      yield* withListing((list) =>
        Effect.all([
          list(url, listing.acquire(["v1"])),
          list(`${url}/other`, listing.acquire(["v1"])),
        ]),
      );
      expect(listing.attempts()).toBe(2);
      yield* withListing((list) => list(url, listing.acquire(["v1"])));
      expect(listing.attempts()).toBe(3);
    }),
  );

  it.effect("coalesces equivalent branch evidence and keeps offline decisions independent", () =>
    Effect.gen(function* () {
      const listing = counted();
      yield* withListing((list) =>
        Effect.gen(function* () {
          const [a, b] = yield* Effect.all(
            [list(url, listing.acquire(["v1"])), list(url, listing.acquire(["v1"]))],
            { concurrency: 2 },
          );
          expect(a).toEqual(b);
          expect(listing.attempts()).toBe(1);
          const rejected = yield* list(url, Effect.fail("offline")).pipe(
            Effect.provideService(NetworkDisabled, true),
            Effect.flip,
          );
          expect(rejected).toBe("offline");
        }),
      );
      const changed = yield* withListing((list) => list(url, listing.acquire(["v2"])));
      expect(changed.tags).toEqual(["v2"]);
      expect(listing.attempts()).toBe(2);
    }),
  );

  it.effect("never shares a failed listing: each waiting listing makes its own attempt", () =>
    Effect.gen(function* () {
      const ownerStarted = yield* Deferred.make<void>();
      const ownerMayFail = yield* Deferred.make<void>();
      let attempts = 0;
      const failing = (failure: string) =>
        Effect.suspend(() => {
          attempts += 1;
          return Effect.fail(failure);
        });
      const outcome = yield* withListing((list) =>
        Effect.gen(function* () {
          const owner = yield* Effect.forkChild(
            Effect.result(
              list(
                url,
                Deferred.succeed(ownerStarted, undefined).pipe(
                  Effect.andThen(Deferred.await(ownerMayFail)),
                  Effect.andThen(failing("owner failed")),
                ),
              ),
            ),
            { startImmediately: true },
          );
          yield* Deferred.await(ownerStarted);
          const waiters = [
            yield* Effect.forkChild(Effect.result(list(url, failing("first failed"))), {
              startImmediately: true,
            }),
            yield* Effect.forkChild(Effect.result(list(url, failing("second failed"))), {
              startImmediately: true,
            }),
          ];
          yield* Deferred.succeed(ownerMayFail, undefined);
          return { owner: yield* Fiber.join(owner), waiters: yield* Fiber.joinAll(waiters) };
        }),
      );
      expect(outcome).toEqual({
        owner: expect.objectContaining({ _tag: "Failure", failure: "owner failed" }),
        waiters: [
          expect.objectContaining({ _tag: "Failure", failure: "first failed" }),
          expect.objectContaining({ _tag: "Failure", failure: "second failed" }),
        ],
      });
      expect(attempts).toBe(3);
    }),
  );

  it.effect("lets a listing that awaited an interrupted one list for itself", () =>
    Effect.gen(function* () {
      const ownerStarted = yield* Deferred.make<void>();
      const listing = counted();
      const outcome = yield* withListing((list) =>
        Effect.gen(function* () {
          const owner = yield* Effect.forkChild(
            list(url, Deferred.succeed(ownerStarted, undefined).pipe(Effect.andThen(Effect.never))),
            { startImmediately: true },
          );
          yield* Deferred.await(ownerStarted);
          const waiter = yield* Effect.forkChild(list(url, listing.acquire(["waiter"])), {
            startImmediately: true,
          });
          yield* Fiber.interrupt(owner);
          const awaited = yield* Fiber.join(waiter);
          // The interrupted attempt no longer holds the URL: a later listing
          // lists afresh, and the listing after it shares that result.
          const later = yield* list(url, listing.acquire(["later"]));
          const latest = yield* list(url, listing.acquire(["latest"]));
          return [awaited.tags, later.tags, latest.tags];
        }),
      );
      expect(outcome).toEqual([["waiter"], ["later"], ["later"]]);
      expect(listing.attempts()).toBe(2);
    }),
  );
});

it.effect(
  "a successful retry keeps its scratch file through confirmation after the preparation scope ends",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const selected = yield* Effect.scoped(
        Effect.gen(function* () {
          const acquire = sharedAcquisitions<string>(yield* Scope.Scope);
          const started = yield* Deferred.make<void>();
          let created = 0;
          const file = yield* Effect.scoped(
            Effect.gen(function* () {
              const owner = yield* Effect.forkChild(
                acquire(
                  "source",
                  Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
                ),
                { startImmediately: true },
              );
              yield* Deferred.await(started);
              const waiter = yield* Effect.forkChild(
                acquire(
                  "source",
                  Effect.gen(function* () {
                    const file = yield* fs.makeTempFileScoped();
                    yield* fs.writeFileString(file, "confirmed source");
                    created++;
                    return file;
                  }),
                ),
                { startImmediately: true },
              );
              yield* Fiber.interrupt(owner);
              return yield* Fiber.join(waiter);
            }),
          );
          expect(created).toBe(1);
          expect(yield* fs.readFileString(file)).toBe("confirmed source");
          return file;
        }),
      );
      expect(yield* fs.exists(selected)).toBe(false);
    }).pipe(Effect.provide(NativePlatformTest)),
);
