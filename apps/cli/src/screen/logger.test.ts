import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Sink from "effect/Sink";
import * as Stdio from "effect/Stdio";
import type { VerbosityLevel } from "../cli-flags/index.js";
import { ScreenLogDrain, ScreenLoggerLive } from "./logger.js";
import { outputState } from "./output.js";

const logger = (
  send: (content: string) => Effect.Effect<void>,
  verbosity: VerbosityLevel = "normal",
) =>
  ScreenLoggerLive(verbosity).pipe(
    Layer.provide(outputState({ machine: true })),
    Layer.provide(
      Stdio.layerTest({
        stderr: () =>
          Sink.forEach((bytes: string | Uint8Array) =>
            send(typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes)),
          ),
      }),
    ),
  );

describe("Screen logger", () => {
  it.effect("preserves debug records in verbose machine output", () =>
    Effect.gen(function* () {
      const writes: Array<string> = [];
      yield* Effect.logDebug("Diagnostic").pipe(
        Effect.provide(
          logger(
            (content) =>
              Effect.sync(() => {
                writes.push(content);
              }),
            "verbose",
          ),
        ),
      );
      expect(JSON.parse(writes.join(""))).toMatchObject({
        type: "log",
        level: "info",
        message: "Diagnostic",
      });
    }),
  );

  it.effect("drains accepted diagnostics and joins the final write during shutdown", () =>
    Effect.gen(function* () {
      const writes: Array<string> = [];
      const entered = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const program = Effect.gen(function* () {
        const { drain } = yield* ScreenLogDrain;
        yield* Effect.logWarning("first", { count: 42n, accessToken: "sensitive" });
        yield* drain;
        expect(writes).toHaveLength(1);
        yield* Effect.logWarning("second");
      }).pipe(
        Effect.provide(
          logger((content) =>
            Effect.gen(function* () {
              yield* Deferred.succeed(entered, undefined);
              yield* Deferred.await(release);
              writes.push(content);
            }),
          ),
        ),
      );
      const fiber = yield* Effect.forkChild(program);
      yield* Deferred.await(entered);
      expect(writes).toEqual([]);
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(fiber);
      expect(writes).toHaveLength(2);
      expect(writes[0]).toContain("first");
      expect(writes[0]).toContain("42");
      expect(writes[0]).not.toContain("sensitive");
      expect(JSON.parse(writes[1] ?? "")).toMatchObject({ level: "warn", message: "second" });
    }),
  );

  it.effect("reports writer defects instead of waiting for an acknowledgement forever", () =>
    Effect.gen(function* () {
      const failure = new Error("output invariant");
      const result = yield* Effect.gen(function* () {
        const { drain } = yield* ScreenLogDrain;
        yield* Effect.logWarning("sample");
        yield* drain;
      }).pipe(Effect.provide(logger(() => Effect.die(failure))), Effect.exit);
      expect(Exit.isFailure(result) && Cause.squash(result.cause)).toBe(failure);
    }),
  );
});
