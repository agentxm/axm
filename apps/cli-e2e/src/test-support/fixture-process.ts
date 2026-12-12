import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import * as Stream from "effect/Stream";
import * as Scope from "effect/Scope";

class FixtureProcessError extends Data.TaggedError("FixtureProcessError")<{
  readonly message: string;
}> {}

/** Vitest owns cancellation and waits until every process and fixture resource has closed. */
export const runInTestScope = <A, E>(
  program: Effect.Effect<A, E, NodeServices.NodeServices | Scope.Scope>,
  signal?: AbortSignal,
) =>
  Effect.runPromise(
    program.pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    signal === undefined ? {} : { signal },
  );

const capture = <E>(stream: Stream.Stream<Uint8Array, E>) =>
  Effect.gen(function* () {
    const decoder = new TextDecoder();
    const output = yield* Stream.runFoldEffect(
      stream,
      () => ({ bytes: 0, text: "" }),
      (state, chunk) => {
        const bytes = state.bytes + chunk.byteLength;
        return bytes > 8 * 1024 * 1024
          ? Effect.fail(new FixtureProcessError({ message: "Fixture output exceeded 8 MiB" }))
          : Effect.succeed({ bytes, text: state.text + decoder.decode(chunk, { stream: true }) });
      },
    );
    return output.text + decoder.decode();
  });

/** A signal is delivered to the CLI itself. Shell fixtures own their entire process group. */
export const runFixtureProcess = <E = never, R = never>(
  command: string,
  args: ReadonlyArray<string>,
  cwd: string,
  env: NodeJS.ProcessEnv,
  interrupt?: {
    readonly signal: "SIGINT" | "SIGTERM";
    readonly when: Effect.Effect<unknown, E, R>;
  },
) =>
  Effect.scopedWith((scope) =>
    Effect.gen(function* () {
      const child = yield* ChildProcess.make(command, args, {
        cwd,
        env,
        stdin: "ignore",
        detached: interrupt === undefined ? undefined : false,
        killSignal: "SIGKILL",
      }).pipe(Scope.provide(scope));
      const status =
        interrupt === undefined
          ? child.exitStatus
          : Effect.raceFirst(
              child.exitStatus,
              interrupt.when.pipe(
                Effect.timeout("30 seconds"),
                Effect.andThen(
                  child.kill({ killSignal: interrupt.signal, forceKillAfter: "5 seconds" }),
                ),
                Effect.andThen(child.exitStatus),
              ),
            );
      const result = yield* Effect.all(
        {
          status,
          stdout: capture(child.stdout),
          stderr: capture(child.stderr),
        },
        { concurrency: 3 },
      ).pipe(Effect.timeout(interrupt === undefined ? "30 seconds" : "36 seconds"));
      return {
        code: result.status._tag === "Exited" ? Number(result.status.code) : null,
        stdout: result.stdout,
        stderr: result.stderr,
      };
    }),
  );

export const runInstaller = (
  args: ReadonlyArray<string>,
  cwd: string,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
) =>
  runFixtureProcess("sh", args, cwd, env).pipe(
    Effect.map(({ code, stdout, stderr }) => ({ exitCode: code ?? 1, stdout, stderr })),
    (program) => runInTestScope(program, signal),
  );
