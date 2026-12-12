import { requestedInterruptionSignal } from "@agentxm/workspace-kernel/operations";
import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as TestClock from "effect/testing/TestClock";
import { EventEmitter } from "node:events";

import { withGracefulShutdown } from "./graceful-shutdown.js";
import { recordProcessExitCode } from "./operation-exit.js";

const signalHost = () => {
  const signals = new EventEmitter();
  const exits: Array<{ code: number; message: string }> = [];
  return Object.assign(signals, {
    exits,
    terminate: (code: number, message: string) => exits.push({ code, message }),
  });
};

describe("graceful shutdown", () => {
  it.effect("the first signal waits for finalizers before reporting an unresolved read", () =>
    Effect.gen(function* () {
      const host = signalHost();
      const started = yield* Deferred.make<void>();
      const finalizing = yield* Deferred.make<void>();
      const gate = yield* Deferred.make<void>();
      const program = Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.ensuring(
          Deferred.succeed(finalizing, undefined).pipe(Effect.andThen(Deferred.await(gate))),
        ),
      );
      const fiber = yield* Effect.forkChild(withGracefulShutdown(program, "json", host));
      yield* Deferred.await(started);
      host.emit("SIGINT");
      yield* Deferred.await(finalizing);
      yield* TestClock.adjust("60 seconds");
      expect(host.exits).toEqual([]);
      yield* Deferred.succeed(gate, undefined);
      expect(yield* Fiber.join(fiber)).toMatchObject({ exitCode: 130 });
      expect(host.exits).toHaveLength(1);
      expect(host.exits[0]?.code).toBe(130);
      expect(JSON.parse(host.exits[0]?.message ?? "")).toMatchObject({
        code: "interrupted",
        signal: "SIGINT",
      });
      expect(host.eventNames()).toEqual([]);
    }),
  );

  it.effect("only a second signal forces exit while cleanup reports the original signal", () =>
    Effect.gen(function* () {
      const host = signalHost();
      const started = yield* Deferred.make<void>();
      const finalizing = yield* Deferred.make<void>();
      const gate = yield* Deferred.make<void>();
      const program = Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.ensuring(
          Effect.gen(function* () {
            yield* Deferred.succeed(finalizing, undefined);
            yield* Deferred.await(gate);
            expect(yield* requestedInterruptionSignal).toBe("SIGTERM");
            yield* recordProcessExitCode(143);
          }),
        ),
      );
      const fiber = yield* Effect.forkChild(withGracefulShutdown(program, "text", host));
      yield* Deferred.await(started);
      host.emit("SIGTERM");
      yield* Deferred.await(finalizing);
      host.emit("SIGINT");
      expect(host.exits).toEqual([
        { code: 130, message: expect.stringContaining("Cancelled by SIGINT.") },
      ]);
      yield* Deferred.succeed(gate, undefined);
      expect(yield* Fiber.join(fiber)).toMatchObject({ exitCode: 143 });
      // The acknowledged document needs no fallback message.
      expect(host.exits).toHaveLength(1);
      expect(host.eventNames()).toEqual([]);
    }),
  );

  it.effect("preserves cleanup defects and removes listeners after interruption", () =>
    Effect.gen(function* () {
      const host = signalHost();
      const started = yield* Deferred.make<void>();
      const failure = new Error("finalizer failed");
      const program = Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.ensuring(Effect.die(failure)),
      );
      const fiber = yield* Effect.forkChild(withGracefulShutdown(program, "json", host));
      yield* Deferred.await(started);
      host.emit("SIGTERM");
      const exit = yield* Fiber.await(fiber);
      expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
      expect(host.exits).toEqual([]);
      expect(host.eventNames()).toEqual([]);
    }),
  );
});
