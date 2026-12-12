// @effect-diagnostics unstableApiUsage:off — The pinned Stdio service provides both production and test sinks.
import { withWork, annotateWork } from "@agentxm/host-primitives/work-observation";
import * as Effect from "effect/Effect";
import * as Data from "effect/Data";
import * as Layer from "effect/Layer";
import * as NodeStdio from "@effect/platform-node/NodeStdio";
import * as Stdio from "effect/Stdio";
import * as Sink from "effect/Sink";
import * as PlatformError from "effect/PlatformError";
import * as Context from "effect/Context";
import * as Ref from "effect/Ref";
import * as Stream from "effect/Stream";
interface TerminalSize {
  readonly columns: number;
  readonly rows: number;
}

const DEFAULT_COLUMNS = 80;
const DEFAULT_ROWS = 24;

export class CredentialDeliveryFailed extends Data.TaggedError("CredentialDeliveryFailed")<{
  readonly cause: unknown;
}> {}

const outputFailureReasons = [
  "EPIPE",
  "EIO",
  "EBADF",
  "ENOSPC",
  "EDQUOT",
  "EACCES",
  "EPERM",
  "ERR_STREAM_DESTROYED",
  "ERR_STREAM_WRITE_AFTER_END",
  "Unknown",
] as const;

export class OutputWriteFailed extends Data.TaggedError("OutputWriteFailed")<{
  readonly channel: "stdout" | "stderr";
  readonly reason: (typeof outputFailureReasons)[number];
}> {
  override get message(): string {
    return `Could not write ${this.channel} (${this.reason}).`;
  }
}

interface WritableOutput {
  readonly write: (content: string, callback: (error?: Error | null) => void) => boolean;
  readonly on: (event: "error", listener: (cause: unknown) => void) => unknown;
  readonly off: (event: "error", listener: (cause: unknown) => void) => unknown;
  readonly once: (event: "error", listener: (cause: unknown) => void) => unknown;
  readonly destroyed: boolean;
  readonly writableEnded: boolean;
}

const writeFailure = (channel: "stdout" | "stderr", cause: unknown) => {
  const code =
    typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
  const reason = outputFailureReasons.find((candidate) => candidate === code) ?? "Unknown";
  return new OutputWriteFailed({ channel, reason });
};

/** Node's write return value controls backpressure; its callback acknowledges delivery. */
export const writeOutput = (
  stream: WritableOutput,
  channel: "stdout" | "stderr",
  content: string,
): Effect.Effect<void, OutputWriteFailed> =>
  Effect.callback<void, OutputWriteFailed>((resume) => {
    let settled = false;
    const cleanup = () => stream.off("error", onError);
    const complete = (cause?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      resume(
        cause === undefined || cause === null
          ? Effect.void
          : Effect.fail(writeFailure(channel, cause)),
      );
    };
    const onError = (cause: unknown) => complete(cause);
    stream.on("error", onError);
    if (stream.destroyed || stream.writableEnded) {
      complete({ code: "ERR_STREAM_DESTROYED" });
      return;
    }
    try {
      stream.write(content, (error) => {
        if (error !== undefined && error !== null) {
          // Node calls the write callback before emitting its corresponding error.
          // Own that trailing event even after cancellation. The guard is
          // removed after this turn if no error event consumes it first.
          const trailingError = () => undefined;
          stream.once("error", trailingError);
          setImmediate(() => stream.off("error", trailingError));
        }
        complete(error);
      });
    } catch (cause) {
      complete(cause);
    }
    return Effect.sync(() => {
      settled = true;
      cleanup();
    });
  }).pipe(
    Effect.tap(() => annotateWork({ "axm.io.bytes": Buffer.byteLength(content) })),
    (effect) =>
      withWork("axm.cli.output", effect, {
        attributes: { "axm.output.channel": channel, "axm.work.executed": 1 },
      }),
  );

/** Node's Terminal reports stdout dimensions. Prompts use stderr, which can be a different terminal. */
export const Dimensions = Context.Reference<
  Effect.Effect<TerminalSize & { readonly stdoutColumns: number }>
>("axm.sh/Dimensions", {
  defaultValue: () =>
    Effect.sync(() => ({
      stdoutColumns: Math.max(1, process.stdout.columns ?? DEFAULT_COLUMNS),
      columns: Math.max(1, process.stderr.columns ?? DEFAULT_COLUMNS),
      rows: Math.max(1, process.stderr.rows ?? DEFAULT_ROWS),
    })),
});

/** Stdio sinks accept text or bytes. The CLI waits for delivery even when Node reports no backpressure. */
export const outputSink = (send: (content: string) => Effect.Effect<void, OutputWriteFailed>) =>
  Sink.forEach((chunk: string | Uint8Array) =>
    send(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString()).pipe(
      Effect.mapError((cause) =>
        PlatformError.systemError({ _tag: "Unknown", module: "Stdio", method: "write", cause }),
      ),
    ),
  );

export const acknowledgedStdio = Layer.effect(
  Stdio.Stdio,
  Effect.map(Stdio.Stdio, (stdio) =>
    Stdio.make({
      ...stdio,
      stdout: () => outputSink((content) => writeOutput(process.stdout, "stdout", content)),
      stderr: () => outputSink((content) => writeOutput(process.stderr, "stderr", content)),
    }),
  ),
).pipe(Layer.provide(NodeStdio.layer));

export interface Channels {
  readonly stdio: Stdio.Stdio;
  readonly failures: Ref.Ref<Partial<Record<"stdout" | "stderr", OutputWriteFailed>>>;
}

export const write = (channels: Channels, channel: "stdout" | "stderr", content: string) =>
  Effect.gen(function* () {
    const failed = (yield* Ref.get(channels.failures))[channel];
    if (failed !== undefined) return yield* failed;
    yield* Stream.make(content).pipe(
      Stream.run(channels.stdio[channel]({ endOnDone: false })),
      Effect.mapError((error) =>
        error.reason.cause instanceof OutputWriteFailed
          ? error.reason.cause
          : writeFailure(channel, error.reason.cause),
      ),
      Effect.tapError((error) =>
        Ref.update(channels.failures, (failures) => ({ ...failures, [channel]: error })),
      ),
    );
  });

export const checkDelivery = (channels: Channels) =>
  Ref.get(channels.failures).pipe(
    Effect.map(({ stdout, stderr }) => stdout ?? stderr),
    Effect.flatMap((failure) => (failure === undefined ? Effect.void : Effect.fail(failure))),
  );

export const stderrIsTTY = (): boolean => process.stderr.isTTY === true;

export const writeDiagnosticLine = (line: string): Effect.Effect<void, OutputWriteFailed> =>
  writeOutput(process.stderr, "stderr", `${line}\n`);

export const makeTestOutputStreams = (options?: {
  readonly stdoutIsTTY?: boolean;
  readonly stderrIsTTY?: boolean;
  readonly columns?: number;
  readonly stdoutColumns?: number;
  readonly rows?: number;
}) => {
  const state: { stdout: string[]; stderr: string[] } = { stdout: [], stderr: [] };
  const columns = options?.columns ?? DEFAULT_COLUMNS;
  return {
    state,
    layer: Layer.merge(
      Layer.succeed(
        Dimensions,
        Effect.succeed({
          columns,
          stdoutColumns: options?.stdoutColumns ?? columns,
          rows: options?.rows ?? DEFAULT_ROWS,
        }),
      ),
      Stdio.layerTest({
        stdoutIsTerminal: Effect.succeed(options?.stdoutIsTTY ?? false),
        stderrIsTerminal: Effect.succeed(options?.stderrIsTTY ?? false),
        stdout: () => outputSink((content) => Effect.sync(() => void state.stdout.push(content))),
        stderr: () => outputSink((content) => Effect.sync(() => void state.stderr.push(content))),
      }),
    ),
  };
};
