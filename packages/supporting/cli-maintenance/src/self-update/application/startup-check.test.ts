import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type { CachedLatestRelease } from "../domain/index.js";
import { checkStartupUpdate } from "./startup-check.js";
import { LatestReleaseCheck, UpdateCheckCache, UpdateCheckUnavailable } from "./update-cache.js";

const context = {
  isJsonOutput: false,
  noUpdateCheckEnv: false,
  isUpgradeCommand: false,
  isNonInteractive: false,
  isStderrTTY: true,
  isAgentSession: false,
};
const unexpected = () => Effect.die("a refresh without a result must not write the cache");

describe("startup application without a delivery or provider", () => {
  it.effect("unavailable cache reads and writes do not fail the invoking command", () =>
    Effect.gen(function* () {
      const attemptedWrite = yield* Deferred.make<CachedLatestRelease>();
      const result = yield* Effect.scoped(
        Effect.gen(function* () {
          const checked = yield* checkStartupUpdate({ localVersion: "1.0.0", context });
          expect(checked).toEqual({
            _tag: "Checked",
            refreshing: true,
            notification: Option.none(),
          });
          expect(yield* Deferred.await(attemptedWrite)).toMatchObject({ version: "2.0.0" });
          return "command completed";
        }),
      ).pipe(
        Effect.provide(
          Layer.mergeAll(
            Layer.succeed(UpdateCheckCache, {
              read: () => Effect.fail(new UpdateCheckUnavailable({ operation: "cache-read" })),
              write: (cache) =>
                Deferred.succeed(attemptedWrite, cache).pipe(
                  Effect.andThen(
                    Effect.fail(new UpdateCheckUnavailable({ operation: "cache-write" })),
                  ),
                ),
            }),
            Layer.succeed(LatestReleaseCheck, { check: () => Effect.succeed("2.0.0") }),
          ),
        ),
      );
      expect(result).toBe("command completed");
    }),
  );

  it.effect("command-scope closure cancels a refresh before its timeout", () =>
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const finished = yield* Deferred.make<void>();
      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* checkStartupUpdate({ localVersion: "1.0.0", context });
          yield* Deferred.await(started);
        }),
      ).pipe(
        Effect.provide(
          Layer.mergeAll(
            Layer.succeed(UpdateCheckCache, {
              read: () => Effect.succeed(Option.none()),
              write: unexpected,
            }),
            Layer.succeed(LatestReleaseCheck, {
              check: () =>
                Deferred.succeed(started, undefined).pipe(
                  Effect.andThen(Effect.never),
                  Effect.ensuring(Deferred.succeed(finished, undefined)),
                ),
            }),
          ),
        ),
      );
      expect(yield* Deferred.isDone(finished)).toBe(true);
    }),
  );
});
