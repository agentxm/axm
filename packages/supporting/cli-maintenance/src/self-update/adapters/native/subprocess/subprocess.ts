import { UpgradeFailed } from "../../../application/errors.js";
import * as Duration from "effect/Duration";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as ServiceMap from "effect/Context";
import * as Stream from "effect/Stream";
import * as CommandLine from "effect/process/CommandLine";
import * as ChildProcess from "effect/process/ChildProcess";
import type { ChildProcessSpawner as ChildProcessSpawnerService } from "effect/process/ChildProcessSpawner";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { redactCredentialText } from "@agentxm/host-primitives";

export interface CommandResult {
  readonly executionState: "not-started" | "exited" | "timed-out";
  readonly exitCode: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly stdoutTruncated?: boolean;
  readonly stderrTruncated?: boolean;
}

export interface RunCommandOptions {
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly timeoutMs?: number;
}

export interface SubprocessService {
  readonly run: (
    command: string,
    args: ReadonlyArray<string>,
    options?: RunCommandOptions,
  ) => Effect.Effect<CommandResult>;
  readonly resolveExecutable: (command: string) => Effect.Effect<string | null, UpgradeFailed>;
}

export class Subprocess extends ServiceMap.Service<Subprocess, SubprocessService>()(
  "@agentxm/cli-maintenance/self-update/adapters/native/subprocess/subprocess",
) {}

const defaultTimeoutMs = 120_000;
const MAX_RETAINED_OUTPUT_BYTES = 8 * 1024;
// Allow for control sequences and redaction before applying the evidence limit.
const MAX_CAPTURE_BYTES = 64 * 1024;

const ansiPattern =
  // eslint-disable-next-line no-control-regex -- intentionally strips terminal control sequences
  /[\u001B\u009B][[\]()#;?]*(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*)?\u0007|(?:(?:\d{1,4}(?:[;:]\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/gu;
const controlsPattern =
  // eslint-disable-next-line no-control-regex -- external process output is untrusted
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu;

export interface SanitizedOutput {
  readonly value: string;
  readonly truncated: boolean;
}

export const sanitizeExternalOutput = (input: string): SanitizedOutput => {
  let value = redactCredentialText(input.replace(ansiPattern, "").replace(controlsPattern, ""));

  const encoded = new TextEncoder().encode(value);
  if (encoded.length <= MAX_RETAINED_OUTPUT_BYTES) {
    return { value, truncated: false };
  }
  value = new TextDecoder("utf-8", { fatal: false }).decode(
    encoded.slice(0, MAX_RETAINED_OUTPUT_BYTES),
  );
  return { value, truncated: true };
};

// Keep draining a noisy installer. Omit an overflowing channel entirely so a
// partial credential cannot reach redaction and a partial query cannot be parsed.
const collectOutput = <E>(stream: Stream.Stream<Uint8Array, E>) =>
  Effect.gen(function* () {
    const bytes = new Uint8Array(MAX_CAPTURE_BYTES);
    const size = yield* Stream.runFold(
      stream,
      () => 0,
      (offset, chunk) => {
        const next = offset + chunk.byteLength;
        if (next <= bytes.byteLength) bytes.set(chunk, offset);
        return next;
      },
    );
    return size > bytes.byteLength
      ? { value: "", truncated: true }
      : sanitizeExternalOutput(new TextDecoder().decode(bytes.subarray(0, size)));
  });

const unavailableResult = (
  executionState: CommandResult["executionState"],
  detail: string,
): CommandResult => ({
  executionState,
  exitCode: null,
  stdout: "",
  stderr: detail,
});

const makeRunCommand =
  (spawner: ChildProcessSpawnerService["Service"]): SubprocessService["run"] =>
  (command, args, options) => {
    const timeoutMs = options?.timeoutMs ?? defaultTimeoutMs;

    return Effect.gen(function* () {
      const spawned = yield* spawner
        .spawn(
          ChildProcess.make(command, args, {
            cwd: options?.cwd,
            env: { ...(options?.env ?? {}) },
            extendEnv: true,
            stdin: "ignore",
            forceKillAfter: "1 second",
          }),
        )
        .pipe(Effect.option);
      if (Option.isNone(spawned)) {
        return unavailableResult(
          "not-started",
          `Failed to execute ${CommandLine.display([command, ...args])}`,
        );
      }

      return yield* Effect.all(
        {
          stdout: collectOutput(spawned.value.stdout),
          stderr: collectOutput(spawned.value.stderr),
          status: spawned.value.exitStatus,
        },
        { concurrency: 3 },
      ).pipe(
        Effect.match({
          onFailure: () => unavailableResult("exited", "Failed to observe command completion"),
          onSuccess: ({ stdout, stderr, status }): CommandResult => ({
            executionState: "exited",
            exitCode: status._tag === "Exited" ? Number(status.code) : null,
            stdout: stdout.value,
            stderr: status._tag === "Signaled" ? `Terminated by ${status.signal}` : stderr.value,
            stdoutTruncated: stdout.truncated,
            stderrTruncated: stderr.truncated,
          }),
        }),
        Effect.timeoutOrElse({
          duration: Duration.millis(timeoutMs),
          orElse: () =>
            Effect.succeed(
              unavailableResult(
                "timed-out",
                `Timed out executing ${CommandLine.display([command, ...args])}`,
              ),
            ),
        }),
      );
    }).pipe(Effect.scoped);
  };

const makeResolveExecutable =
  (fs: FileSystem.FileSystem, pathService: Path.Path): SubprocessService["resolveExecutable"] =>
  (command) =>
    Effect.gen(function* () {
      const pathValue = yield* Config.String("PATH").pipe(Config.withDefault(""));
      const extensions =
        process.platform === "win32"
          ? yield* Config.String("PATHEXT").pipe(
              Config.withDefault(".COM;.EXE;.BAT;.CMD"),
              Config.map((value) => value.split(";")),
            )
          : [""];
      const candidates = pathService.isAbsolute(command)
        ? [command]
        : pathValue
            .split(process.platform === "win32" ? ";" : ":")
            .filter((entry) => entry.length > 0)
            .flatMap((entry) =>
              extensions.map((extension) => pathService.join(entry, `${command}${extension}`)),
            );
      for (const candidate of candidates) {
        const info = yield* fs.stat(candidate).pipe(Effect.option);
        if (
          Option.isSome(info) &&
          info.value.type === "File" &&
          (process.platform === "win32" || (info.value.mode & 0o111) !== 0)
        ) {
          return candidate;
        }
      }
      return null;
    }).pipe(
      Effect.mapError(
        (cause) =>
          new UpgradeFailed({
            category: "internal",
            step: "resolve-command-configuration",
            detail: "The executable search configuration could not be loaded",
            cause,
          }),
      ),
    );

export const SubprocessLive = Layer.effect(
  Subprocess,
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const fs = yield* FileSystem.FileSystem;
    const pathService = yield* Path.Path;
    return {
      run: makeRunCommand(spawner),
      resolveExecutable: makeResolveExecutable(fs, pathService),
    };
  }),
);
