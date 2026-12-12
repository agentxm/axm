// @effect-diagnostics nodeBuiltinImport:off — signal exits must bypass buffered process streams synchronously
import { writeSync } from "node:fs";
import { InterruptionSignalSource } from "@agentxm/workspace-kernel/operations";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import { SignalExitCode } from "../app-error/index.js";
import { interruptionFallback } from "../screen/index.js";
import { OperationExit, makeOperationExit } from "./operation-exit.js";
import type { OutputFormat } from "./output-mode.js";
import { processOutcome } from "./process-outcome.js";

type Signal = "SIGINT" | "SIGTERM";

interface SignalHost {
  readonly on: (signal: Signal, listener: () => void) => void;
  readonly off: (signal: Signal, listener: () => void) => void;
  readonly terminate: (exitCode: number, message: string) => void;
}

const processHost: SignalHost = {
  on: (signal, listener) => process.on(signal, listener),
  off: (signal, listener) => process.off(signal, listener),
  terminate: (exitCode, message) => {
    try {
      writeSync(2, message);
    } finally {
      // The signal still determines the exit when stderr is already closed.
      process.exit(exitCode);
    }
  },
};

/**
 * The first signal requests interruption. Joining the supervised child waits
 * for restoration, lock release and settlement. Only a second signal bypasses
 * that wait. Keep the signal and both listeners local to this invocation.
 */
export const withGracefulShutdown = <A, E, R>(
  program: Effect.Effect<A, E, R>,
  format: OutputFormat,
  host: SignalHost = processHost,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      let requested: Signal | undefined;
      const operationExit = yield* makeOperationExit;
      const fiber = yield* Effect.forkChild(
        program.pipe(
          Effect.provideService(OperationExit, operationExit),
          Effect.provideService(InterruptionSignalSource, { requestedSignal: () => requested }),
        ),
      );
      const terminate = (signal: Signal) =>
        host.terminate(SignalExitCode[signal], interruptionFallback(signal, format === "json"));
      for (const signal of ["SIGINT", "SIGTERM"] as const) {
        const listener = () => {
          if (requested !== undefined) return terminate(signal);
          requested = signal;
          // Synchronous Node callback, as in NodeRuntime. The join below owns completion.
          fiber.interruptUnsafe(fiber.id);
        };
        yield* Effect.acquireRelease(
          Effect.sync(() => host.on(signal, listener)),
          () => Effect.sync(() => host.off(signal, listener)),
        );
      }
      return yield* Fiber.join(fiber).pipe(
        Effect.catchCause((cause) =>
          Effect.gen(function* () {
            if (requested === undefined || !Cause.hasInterruptsOnly(cause))
              return yield* Effect.failCause(cause);
            const exitCode = SignalExitCode[requested];
            // Settling an operation doesn't imply that its document was delivered.
            const reported = yield* Ref.get(operationExit.processExitCode);
            if (!Option.contains(reported, exitCode)) terminate(requested);
            return processOutcome(exitCode);
          }),
        ),
      );
    }),
  );
