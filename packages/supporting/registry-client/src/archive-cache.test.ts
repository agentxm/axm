import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { computeIntegrity } from "@agentxm/host-primitives";
import { makeArchiveCache } from "./archive-cache.js";

const withCache = <A, E>(
  use: (cacheRoot: string) => Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>,
) => {
  const tempRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-archive-cache-"));
  const cacheRoot = nodePath.join(tempRoot, "archives");
  return use(cacheRoot).pipe(
    Effect.ensuring(Effect.sync(() => rmSync(tempRoot, { recursive: true, force: true }))),
    Effect.provide(NodeServices.layer),
  );
};

describe("ArchiveCache", () => {
  it.effect("keeps a shared acquisition running when its first caller is interrupted", () =>
    withCache((cacheRoot) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const cache = yield* makeArchiveCache(fs, path, cacheRoot);
        const archive = new Uint8Array([8, 7, 6]);
        const integrity = yield* computeIntegrity(archive);
        const started = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        const fetches = yield* Ref.make(0);
        const interrupted = yield* Ref.make(false);
        const fetch = Ref.update(fetches, (count) => count + 1).pipe(
          Effect.andThen(Deferred.succeed(started, undefined)),
          Effect.andThen(Deferred.await(release)),
          Effect.as(archive),
          Effect.onInterrupt(() => Ref.set(interrupted, true)),
        );
        const first = yield* cache
          .load("selection", integrity, fetch)
          .pipe(Effect.forkChild({ startImmediately: true }));
        yield* Deferred.await(started);
        const second = yield* cache
          .load("selection", integrity, fetch)
          .pipe(Effect.forkChild({ startImmediately: true }));
        yield* Fiber.interrupt(first);
        expect(yield* Ref.get(interrupted)).toBe(false);
        expect(yield* Ref.get(fetches)).toBe(1);
        yield* Deferred.succeed(release, undefined);
        const survivor = yield* Fiber.join(second);
        expect(Array.from(survivor.archive)).toEqual([8, 7, 6]);
        expect(survivor.verified).toBeUndefined();
        expect(survivor.archive).not.toBe(archive);
        expect(
          Array.from((yield* cache.load("selection", integrity, Effect.die("cache miss"))).archive),
        ).toEqual([8, 7, 6]);
      }),
    ),
  );

  it.effect("abandons a lookup after its last caller leaves and admits work during cleanup", () =>
    withCache((cacheRoot) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const cache = yield* makeArchiveCache(fs, path, cacheRoot);
        const archive = new Uint8Array([8, 7, 6]);
        const integrity = yield* computeIntegrity(archive);
        const started = yield* Deferred.make<void>();
        const finalizing = yield* Deferred.make<void>();
        const finishFinalizer = yield* Deferred.make<void>();
        const fetch = Deferred.succeed(started, undefined).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() =>
            Deferred.succeed(finalizing, undefined).pipe(
              Effect.andThen(Deferred.await(finishFinalizer)),
            ),
          ),
        );
        const first = yield* cache.load("selection", integrity, fetch).pipe(Effect.forkChild);
        yield* Deferred.await(started);
        const interrupted = yield* Fiber.interrupt(first).pipe(
          Effect.forkChild({ startImmediately: true }),
        );
        yield* Deferred.await(finalizing);
        yield* Effect.gen(function* () {
          expect(
            Array.from(
              (yield* cache.load("selection", integrity, Effect.succeed(archive))).archive,
            ),
          ).toEqual([8, 7, 6]);
        }).pipe(Effect.ensuring(Deferred.succeed(finishFinalizer, undefined)));
        yield* Fiber.join(interrupted);
        expect(
          Array.from((yield* cache.load("selection", integrity, Effect.die("cache miss"))).archive),
        ).toEqual([8, 7, 6]);
      }),
    ),
  );

  it.effect("amortizes pruning while protecting an active archive", () =>
    withCache((cacheRoot) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const cache = yield* makeArchiveCache(fs, path, cacheRoot, { maxBytes: 5 });
        const archives = [
          new Uint8Array([1, 1, 1]),
          new Uint8Array([2, 2, 2]),
          new Uint8Array([3, 3, 3]),
          new Uint8Array([4, 4, 4]),
        ];
        const integrities = yield* Effect.forEach(archives, computeIntegrity);
        const activeArchive = archives[0];
        const activeIntegrity = integrities[0];
        if (activeArchive === undefined || activeIntegrity === undefined) {
          return yield* Effect.die("Expected active archive");
        }
        const started = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        const active = yield* cache
          .load(
            "active-selection",
            activeIntegrity,
            cache
              .write(activeIntegrity, activeArchive, { prune: false })
              .pipe(
                Effect.andThen(Deferred.succeed(started, undefined)),
                Effect.andThen(Deferred.await(release)),
                Effect.as(activeArchive),
              ),
          )
          .pipe(Effect.forkChild);
        yield* Deferred.await(started);
        for (let index = 1; index < archives.length; index++) {
          const archive = archives[index];
          const integrity = integrities[index];
          if (archive === undefined || integrity === undefined) continue;
          yield* cache.write(integrity, archive);
        }
        expect((yield* cache.status()).entries).toBe(4);
        yield* cache.write(activeIntegrity, activeArchive);
        expect(Option.isSome(yield* cache.read(activeIntegrity))).toBe(true);
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(active);
      }),
    ),
  );
});
