import { describe, expect, it, vi } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import { ReleaseAssetTargetConflict, makeReleaseAssetReader } from "./release-asset-readback.js";

const releaseCommit = "a".repeat(40);
const bytes = new TextEncoder().encode("axm binary");

describe("GitHub Release asset readback", () => {
  it.effect("rejects a release whose target is not the release commit", () =>
    Effect.gen(function* () {
      const read = yield* makeReleaseAssetReader({
        releaseCommit,
        viewRelease: Effect.succeed({ targetCommitish: "b".repeat(40), assets: [] }),
        downloadAsset: () => Effect.succeed(bytes),
      });
      const failure = yield* Effect.flip(read({ name: "axm", size: bytes.byteLength }));
      expect(failure).toBeInstanceOf(ReleaseAssetTargetConflict);
      expect(failure).toMatchObject({
        _tag: "ReleaseAssetTargetConflict",
        expected: releaseCommit,
        observed: "b".repeat(40),
      });
    }),
  );

  it.effect(
    "shares a pending view, isolates reader interruption, and refreshes settled views",
    () =>
      Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        const finish = yield* Deferred.make<void>();
        const view = vi.fn();
        const read = yield* makeReleaseAssetReader({
          releaseCommit,
          viewRelease: Effect.gen(function* () {
            view();
            yield* Deferred.succeed(started, undefined);
            yield* Deferred.await(finish);
            return { targetCommitish: releaseCommit, assets: [] };
          }),
          downloadAsset: () => Effect.succeed(bytes),
        });
        const first = yield* Effect.forkChild(read({ name: "one", size: 0 }));
        yield* Deferred.await(started);
        // Join the pending lookup before interrupting its first reader.
        const second = yield* Effect.forkChild(read({ name: "two", size: 0 }), {
          startImmediately: true,
        });
        yield* Fiber.interrupt(first);
        yield* Deferred.succeed(finish, undefined);
        expect(yield* Fiber.join(second)).toBeNull();
        expect(view).toHaveBeenCalledTimes(1);
        yield* read({ name: "three", size: 0 });
        expect(view).toHaveBeenCalledTimes(2);
      }),
  );
});
