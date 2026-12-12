/** Installed release commands use the platform spawner so interruption owns the child. */
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { runScriptCommand } from "./command-output.js";

export const RELEASE_NX_ENV = {
  NX_TUI: "false",
  NX_DEFAULT_OUTPUT_STYLE: "static",
  NX_TASKS_RUNNER_DYNAMIC_OUTPUT: "false",
};

export class ReleaseCommandFailed extends Data.TaggedError("ReleaseCommandFailed")<{
  readonly command: string;
  readonly status: ChildProcessSpawner.ExitStatus;
}> {
  override get message(): string {
    return this.status._tag === "Signaled"
      ? `${this.command} terminated by ${this.status.signal}.`
      : `${this.command} exited with status ${this.status.code}.`;
  }
}

export class ReleaseValidationFailed extends Data.TaggedError("ReleaseValidationFailed")<{
  readonly operation: string;
  readonly cause: unknown;
}> {
  override get message(): string {
    return `${this.operation}: ${this.cause instanceof Error ? this.cause.message : String(this.cause)}`;
  }
}

/** Lift the existing deterministic release validators without losing expected failures. */
export const releaseValidation = <A>(operation: string, validate: () => A) =>
  Effect.try({
    try: validate,
    catch: (cause) => new ReleaseValidationFailed({ operation, cause }),
  });

type Options = Pick<ChildProcess.CommandOptions, "cwd" | "env" | "extendEnv">;

const execute = Effect.fnUntraced(function* (
  spawner: ChildProcessSpawner.ChildProcessSpawner["Service"],
  command: string,
  args: readonly string[],
  options: ChildProcess.CommandOptions,
) {
  // Match the pre-install release budget for Git inventories and paginated GH output.
  const { stdout, status } = yield* runScriptCommand(
    spawner,
    ChildProcess.make(command, args, { ...options, stderr: "inherit" }),
    64 * 1024 * 1024,
  );
  if (status._tag === "Signaled" || status.code !== 0)
    return yield* new ReleaseCommandFailed({ command, status });
  return stdout.trim();
});

export const runReleaseCommand = Effect.fnUntraced(function* (
  command: string,
  args: readonly string[],
  options: Options = {},
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  yield* execute(spawner, command, args, { ...options, stdin: "inherit", stdout: "inherit" });
});

/** Bind the invocation's spawner once when constructing a longer-lived capability. */
export const makeReleaseCommandCapture =
  (spawner: ChildProcessSpawner.ChildProcessSpawner["Service"]) =>
  (command: string, args: readonly string[], options: Options = {}) =>
    execute(spawner, command, args, { ...options, stdout: "pipe" });

export const captureReleaseCommand = Effect.fnUntraced(function* (
  command: string,
  args: readonly string[],
  options: Options = {},
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  return yield* makeReleaseCommandCapture(spawner)(command, args, options);
});
