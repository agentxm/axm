import { redactCredentialValue } from "@agentxm/host-primitives";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import type * as Cause from "effect/Cause";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as Inspectable from "effect/Inspectable";
import * as Queue from "effect/Queue";
import * as References from "effect/References";
import * as Stream from "effect/Stream";
import * as Context from "effect/Context";

import { verbosityToLogLevel, type VerbosityLevel } from "../cli-flags/index.js";
import { Output, writeLog, type LogRecord } from "./output.js";

const messageText = (message: unknown): string => {
  try {
    const redacted = redactCredentialValue(message);
    const part = (value: unknown) => Inspectable.toStringUnknown(value, 0);
    return Array.isArray(redacted) ? redacted.map(part).join(" ") : part(redacted);
  } catch {
    // Foreign values can throw during inspection. Never fall back to unredacted input.
    return "[unavailable diagnostic]";
  }
};

const level = (value: Logger.Options<unknown>["logLevel"]): LogRecord["level"] => {
  switch (value) {
    case "Trace":
      return "trace";
    case "Debug":
      return "debug";
    case "Info":
      return "info";
    case "Warn":
      return "warn";
    case "Error":
      return "error";
    case "Fatal":
      return "fatal";
    case "None":
    case "All":
      return "info";
  }
};

/** Wait for diagnostics already accepted by this invocation's logger. */
export class ScreenLogDrain extends Context.Service<
  ScreenLogDrain,
  {
    readonly drain: Effect.Effect<void>;
  }
>()("axm.sh/screen/logger/ScreenLogDrain") {}

/** Install the Effect logger as a serialized producer into the Output transcript. */
export const ScreenLoggerLive = (
  verbosity: VerbosityLevel,
): Layer.Layer<ScreenLogDrain, never, Output> =>
  Layer.unwrap(
    Effect.gen(function* () {
      const screen = yield* Output;
      // The synchronous logger cannot apply backpressure. This invocation owns
      // its lossless queue and ends intake before joining the final write.
      const queue = yield* Queue.unbounded<LogRecord | Deferred.Deferred<void>, Cause.Done>();
      const writer = yield* Stream.fromQueue(queue).pipe(
        Stream.runForEach((entry) =>
          "level" in entry
            ? // Delivery failures are retained by Output and checked after drain.
              writeLog(screen, entry).pipe(Effect.ignore)
            : Deferred.succeed(entry, undefined).pipe(Effect.asVoid),
        ),
        Effect.forkScoped,
      );
      yield* Effect.addFinalizer(() => Queue.end(queue).pipe(Effect.andThen(Fiber.join(writer))));
      const drain = Effect.gen(function* () {
        // A FIFO acknowledgement covers only records already accepted. If the
        // writer dies, propagate its cause instead of waiting on a lost marker.
        const ack = yield* Deferred.make<void>();
        if (!(yield* Queue.offer(queue, ack))) return yield* Fiber.join(writer);
        yield* Effect.raceFirst(Deferred.await(ack), Fiber.join(writer));
      });
      const logger = Logger.make<unknown, void>((options) => {
        // An unbounded queue refuses a record only after this invocation closes.
        Queue.offerUnsafe(queue, {
          level: level(options.logLevel),
          message: messageText(options.message),
        });
      });
      return Layer.mergeAll(
        Logger.layer([logger], { mergeWithExisting: false }),
        Layer.succeed(ScreenLogDrain, { drain }),
        Layer.succeed(References.LogToStderr, true),
        Layer.succeed(References.MinimumLogLevel, verbosityToLogLevel(verbosity, screen.machine)),
      );
    }),
  );
