/** Installed verification owns each process until its streams and exit have settled. */
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import type * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { runScriptCommand } from "./command-output.js";

export class VerificationFailed extends Data.TaggedError("VerificationFailed")<{
  readonly detail: string;
  readonly cause?: unknown;
}> {
  override get message(): string {
    return this.detail;
  }
}

export class VerificationCommandFailed extends Data.TaggedError("VerificationCommandFailed")<{
  readonly command: string;
  readonly status: ChildProcessSpawner.ExitStatus;
  readonly stdout: string;
  readonly stderr: string;
}> {
  override get message(): string {
    return [
      this.status._tag === "Signaled"
        ? `Command failed (${this.command}) with signal ${this.status.signal}.`
        : `Command failed (${this.command}) with exit ${this.status.code}.`,
      this.stdout.trim(),
      this.stderr.trim(),
    ]
      .filter((line) => line.length > 0)
      .join("\n");
  }
}

export const runVerificationCommand = Effect.fnUntraced(function* (
  command: ChildProcess.StandardCommand,
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const { stdout, stdoutBytes, stderr, status } = yield* runScriptCommand(
    spawner,
    command,
    16 * 1024 * 1024,
  );
  if (status._tag === "Signaled" || status.code !== 0)
    return yield* new VerificationCommandFailed({
      command: command.command,
      status,
      stdout,
      stderr,
    });
  return { stdout, stdoutBytes, stderr };
});
