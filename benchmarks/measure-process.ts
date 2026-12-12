import { spawn } from "node:child_process";
import * as Data from "effect/Data";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";

export class MeasurementError extends Data.TaggedError("MeasurementError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

interface Observation {
  readonly firstByteMs: number | undefined;
  readonly exitMs: number;
  readonly closeMs: number;
  readonly code: number | null;
  readonly stdout: Buffer;
  readonly stderr: Buffer;
}

/**
 * Record the native launch, exit and pipe close events themselves. Measuring
 * around ChildProcess.spawn includes cwd validation, and resuming an exitStatus
 * fiber adds scheduling delay. Neither belongs in the CLI latency score.
 */
export const measureProcess = Effect.fnUntraced(function* (options: {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly timeoutMillis: number;
  readonly retain?: (output: Observation) => Effect.Effect<void, MeasurementError>;
}) {
  const closed = yield* Deferred.make<Observation>();
  const result = yield* Deferred.make<Observation, MeasurementError>();
  const fail = (message: string, cause?: unknown) =>
    Deferred.doneUnsafe(result, Effect.fail(new MeasurementError({ message, cause })));
  return yield* Effect.acquireUseRelease(
    Effect.try({
      try: () => {
        const started = performance.now();
        const child = spawn(options.command, options.args, {
          cwd: options.cwd,
          env: options.env,
          stdio: ["ignore", "pipe", "pipe"],
          detached: process.platform !== "win32",
        });
        let firstByteMs: number | undefined;
        let exitMs: number | undefined;
        child.once("exit", () => {
          exitMs = performance.now() - started;
        });
        child.once("error", (cause) => fail("Benchmark process failed.", cause));
        const capture = (channel: "stdout" | "stderr") => {
          const chunks: Buffer[] = [];
          let remaining = 64 * 1024 * 1024;
          child[channel].on("data", (chunk: Buffer) => {
            if (chunk.byteLength > 0) firstByteMs ??= performance.now() - started;
            remaining -= chunk.byteLength;
            if (remaining >= 0) chunks.push(chunk);
            else fail(`Benchmark ${channel} exceeded 64 MiB.`);
          });
          child[channel].once("error", (cause) => fail(`Cannot read ${channel}.`, cause));
          return chunks;
        };
        const stdout = capture("stdout");
        const stderr = capture("stderr");
        child.once("close", (code) => {
          const closeMs = performance.now() - started;
          if (exitMs === undefined) fail("CLI process exited without a clock observation.");
          const output = Effect.succeed({
            code,
            firstByteMs,
            exitMs: exitMs ?? closeMs,
            closeMs,
            stdout: Buffer.concat(stdout),
            stderr: Buffer.concat(stderr),
          });
          Deferred.doneUnsafe(closed, output);
          Deferred.doneUnsafe(result, output);
        });
        return child;
      },
      catch: (cause) =>
        new MeasurementError({ message: "Cannot start the benchmark process.", cause }),
    }),
    () =>
      Deferred.await(result).pipe(
        Effect.timeoutOrElse({
          duration: options.timeoutMillis,
          orElse: () =>
            Effect.fail(
              new MeasurementError({ message: "The benchmark process exceeded its deadline." }),
            ),
        }),
      ),
    (child) =>
      Effect.gen(function* () {
        if (!(yield* Deferred.isDone(closed))) {
          // The RSS wrapper and executable share a process group. Wait for the
          // pipes to close before any caller can tear down the trial directory.
          yield* Effect.try({
            try: () => {
              if (child.pid !== undefined && process.platform !== "win32") {
                process.kill(-child.pid, "SIGKILL");
              } else child.kill("SIGKILL");
            },
            catch: (cause) =>
              new MeasurementError({ message: "Cannot stop the benchmark process.", cause }),
          }).pipe(
            Effect.catchIf(
              (error) => isGone(error.cause),
              () => Effect.void,
            ),
          );
        }
        const output = yield* Deferred.await(closed);
        if (options.retain) yield* options.retain(output);
      }),
  );
});

const isGone = (cause: unknown) =>
  cause instanceof Error && "code" in cause && cause.code === "ESRCH";
