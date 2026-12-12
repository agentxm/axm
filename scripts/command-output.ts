import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

export class CommandOutputTooLarge extends Data.TaggedError("CommandOutputTooLarge")<{
  readonly channel: "stdout" | "stderr";
  readonly limit: number;
}> {
  override get message(): string {
    return `Command ${this.channel} exceeded ${this.limit} bytes.`;
  }
}

/** Count bytes before decoding. Never return a truncated manifest or file list. */
export const readCommandText = <E>(
  stream: Stream.Stream<Uint8Array, E>,
  channel: "stdout" | "stderr",
  limit: number,
) =>
  stream.pipe(
    Stream.mapAccumEffect(
      () => limit,
      (remaining, chunk) =>
        chunk.byteLength > remaining
          ? Effect.fail(new CommandOutputTooLarge({ channel, limit }))
          : Effect.succeed([remaining - chunk.byteLength, [chunk]] as const),
    ),
    Stream.decodeText(),
    Stream.mkString,
  );

/** Keep both pipes draining through exit. A failed reader closes the child's scope. */
export const runScriptCommand = Effect.fnUntraced(function* (
  spawner: ChildProcessSpawner.ChildProcessSpawner["Service"],
  command: ChildProcess.StandardCommand,
  limit: number,
) {
  const child = yield* spawner.spawn(
    ChildProcess.make(command.command, command.args, {
      stdin: "ignore",
      forceKillAfter: "1 second",
      ...command.options,
    }),
  );
  return yield* Effect.all(
    {
      stdout: readCommandText(child.stdout, "stdout", limit),
      stderr: readCommandText(child.stderr, "stderr", limit),
      status: child.exitStatus,
    },
    { concurrency: 3 },
  );
}, Effect.scoped);
