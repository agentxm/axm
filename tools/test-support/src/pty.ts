/**
 * Pseudo-terminal harness: run a command under a real terminal.
 *
 * Application-owned prompts and waits only exist when stdin is a terminal:
 * raw mode, key decoding, and the cleanup that follows an interrupt are the
 * parts no unit test reaches. This harness runs a command under a real PTY of
 * a declared size, replays a script of waits and key writes against it, and
 * reports what the terminal emitted together with the two process-level facts
 * the design depends on — that raw mode was handed back and the cursor was
 * left visible.
 *
 * The PTY itself is Bun's (`Bun.Terminal`), the one pseudo-terminal in this
 * repository's toolchain and available only inside the Bun runtime, while
 * Vitest runs under Node. `pty-driver.ts` is therefore spawned under Bun for
 * each run and speaks one JSON request and one JSON result over its own pipes;
 * everything the subject writes goes to the PTY instead. The E2E suite runs
 * the axm artifact through it, and the terminal design lab runs the CLI from
 * source.
 *
 * What comes back is a transcript, not an emulated screen grid: prompts
 * repaint their whole block, so the frame a key produced is the output that
 * followed it, reported per action as `emitted`. `replayPtyRun` interprets the
 * exact bytes with a headless terminal when the screen a person would see is
 * the evidence.
 */

import { fileURLToPath } from "node:url";

import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import type { KeyStep } from "./key-steps.js";
import {
  PtyDriverError,
  decodePtyDriverResult,
  encodePtyDriverRequest,
  maxReportBytes,
  settleCapMs,
  visibleText,
  type PtyAction,
  type PtyDriverRequest,
  type PtyDriverResult,
} from "./pty-protocol.js";
import {
  makeTerminalReplay,
  replayBytes,
  resizeTerminal,
  terminalTranscript,
} from "./terminal-replay.js";

export type { PtyAction } from "./pty-protocol.js";

export interface PtyRunOptions {
  /** Record bounded output and interaction times relative to subject launch. */
  readonly captureTiming?: boolean;
  /** Deliver SIGINT once an external fixture creates the marker. */
  readonly interruptOnFile?: string;
  readonly firstInput?: PtyDriverRequest["firstInput"];
  readonly columns?: number | undefined;
  readonly rows?: number | undefined;
  readonly cwd?: string | undefined;
  /** The complete child environment. Entries with undefined values are omitted. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  readonly actions?: ReadonlyArray<PtyAction> | undefined;
  /** Budget for one `awaiting` action. Default 30s. */
  readonly awaitTimeout?: number | undefined;
  /** Budget for the subject to exit after the last action. Default 15s. */
  readonly exitTimeout?: number | undefined;
}

export interface PtyRunResult extends Omit<PtyDriverResult, "localFlags"> {
  /** The same output with escape sequences removed and newlines normalised. */
  readonly transcript: string;
  /** Whether the subject left canonical mode and echo back on the terminal. */
  readonly rawModeRestored: boolean;
  /** Whether the cursor was visible when the subject let go of the terminal. */
  readonly cursorRestored: boolean;
}

/**
 * Bun allocates a pseudo-terminal on POSIX only. The suite's Windows coverage
 * runs from its own config and its own files, so a Windows host skips rather
 * than fails.
 */
export const ptyIsSupported = process.platform === "darwin" || process.platform === "linux";

// termios `c_lflag` bits. ECHO agrees across the supported platforms; ICANON
// does not, so the two values are named rather than shared.
const ECHO = 0x8;
const ICANON = process.platform === "linux" ? 0x2 : 0x100;

const HIDE_CURSOR = "\u001B[?25l";
const SHOW_CURSOR = "\u001B[?25h";

/** An environment's set variables, for the environment a subject is given. */
const definedEntries = (
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

const driverPath = fileURLToPath(new URL("./pty-driver.ts", import.meta.url));

export { PtyDriverError };

const readPipe = <E>(stream: Stream.Stream<Uint8Array, E>, limit: number) =>
  stream.pipe(
    Stream.mapAccumEffect(
      () => limit,
      (remaining, chunk) =>
        chunk.byteLength > remaining
          ? Effect.fail(new PtyDriverError({ message: "PTY driver output exceeded its limit." }))
          : Effect.succeed([remaining - chunk.byteLength, [chunk]] as const),
    ),
    Stream.decodeText(),
    Stream.mkString,
  );

const runDriver = Effect.fnUntraced(function* (request: PtyDriverRequest) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  // Only the subject receives the isolated environment. Never echo that
  // environment or the raw transcript in an error about the wire format.
  const requestText = yield* encodePtyDriverRequest(request).pipe(
    Effect.mapError(() => new PtyDriverError({ message: "Invalid PTY request." })),
  );
  const child = yield* spawner
    .spawn(
      ChildProcess.make("bun", ["run", driverPath], {
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
        forceKillAfter: "2 seconds",
      }),
    )
    .pipe(
      Effect.mapError(() => new PtyDriverError({ message: "Could not start the Bun PTY driver." })),
    );
  const { stdout, stderr, status } = yield* Effect.all(
    {
      input: Stream.run(Stream.make(new TextEncoder().encode(requestText)), child.stdin),
      stdout: readPipe(child.stdout, maxReportBytes),
      stderr: readPipe(child.stderr, 64 * 1024),
      status: child.exitStatus,
    },
    { concurrency: 4 },
  ).pipe(
    Effect.mapError((error) =>
      error instanceof PtyDriverError
        ? error
        : new PtyDriverError({ message: "PTY driver I/O failed." }),
    ),
  );
  if (status._tag === "Signaled")
    return yield* new PtyDriverError({ message: `The PTY driver terminated by ${status.signal}.` });
  if (status.code !== 0)
    return yield* new PtyDriverError({
      message: `The PTY driver exited with ${status.code}.\n${stderr}`,
    });
  return yield* decodePtyDriverResult(stdout).pipe(
    Effect.mapError(
      () => new PtyDriverError({ message: "The PTY driver did not report a valid result." }),
    ),
  );
}, Effect.scoped);

/**
 * Run under a real terminal, keeping the Bun driver scoped through all I/O.
 * The subject reports its own exit timeout. A stuck driver is a harness failure.
 *
 * @example
 * ```ts
 * import { runUnderPtyEffect } from "@agentxm/test-support/pty";
 * const version = runUnderPtyEffect({ runtime: "binary", path: process.execPath }, ["--version"]);
 * ```
 */
export const runUnderPtyEffect = Effect.fn("Pty.run")(function* (
  subject: PtyDriverRequest["subject"],
  args: ReadonlyArray<string>,
  options: PtyRunOptions = {},
): Effect.fn.Return<PtyRunResult, PtyDriverError, ChildProcessSpawner.ChildProcessSpawner> {
  if (!ptyIsSupported)
    return yield* new PtyDriverError({
      message: `No pseudo-terminal is available on ${process.platform}.`,
    });
  const request: PtyDriverRequest = {
    subject,
    ...(options.captureTiming ? { captureTiming: true } : {}),
    ...(options.interruptOnFile ? { interruptOnFile: options.interruptOnFile } : {}),
    ...(options.firstInput ? { firstInput: options.firstInput } : {}),
    args,
    columns: options.columns ?? 100,
    rows: options.rows ?? 30,
    cwd: options.cwd ?? process.cwd(),
    env: definedEntries(options.env ?? {}),
    actions: options.actions ?? [],
    awaitTimeoutMs: options.awaitTimeout ?? 30_000,
    exitTimeoutMs: options.exitTimeout ?? 15_000,
  };
  // The outer guard includes startup, per-action redraws, and report delivery.
  const budget = request.actions.reduce(
    (ms, action) => ms + settleCapMs + ("awaiting" in action ? request.awaitTimeoutMs : 0),
    request.exitTimeoutMs + 10_000,
  );
  const { localFlags, output, ...reported } = yield* runDriver(request).pipe(
    Effect.timeoutOrElse({
      duration: budget,
      orElse: () => Effect.fail(new PtyDriverError({ message: "The PTY driver timed out." })),
    }),
  );
  const hidden = output.lastIndexOf(HIDE_CURSOR);
  return {
    ...reported,
    output,
    transcript: visibleText(output),
    rawModeRestored: (localFlags & ICANON) !== 0 && (localFlags & ECHO) !== 0,
    cursorRestored: hidden === -1 || output.lastIndexOf(SHOW_CURSOR) > hidden,
  };
});

/**
 * The pseudo-terminal action one key step takes: its wait, the bytes its key sends, or its resize.
 *
 * @example
 * ```ts
 * import { ptyActionOf } from "@agentxm/test-support/pty";
 * ptyActionOf({ _tag: "Await", text: "Ready" }); // { awaiting: "Ready" }
 * ```
 */
export const ptyActionOf = (step: KeyStep): PtyAction => {
  switch (step._tag) {
    case "Await":
      return { awaiting: step.text };
    case "Press":
      return { send: step.key.sequence };
    case "Resize":
      return { resize: step.size };
  }
};

/**
 * The screen after each action of a run, in order, and after everything the
 * subject wrote once the last action had settled. A resize action resizes the
 * replay terminal before the bytes that followed it are interpreted.
 * Pass the initial dimensions of the captured terminal. The replay closes its own scope.
 * Emulator failures surface as defects.
 *
 * @example
 * ```ts
 * import { replayPtyRun } from "@agentxm/test-support/pty";
 * replayPtyRun({ actions: [], output: "Ready\r\n" }, 80, 24);
 * ```
 */
export const replayPtyRun = (
  result: Pick<PtyRunResult, "actions" | "output">,
  columns: number,
  rows: number,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      // PTY output already carries the line discipline's carriage returns.
      const terminal = yield* makeTerminalReplay({ columns, rows, convertEol: false });
      let consumed = 0;
      const afterActions: Array<string> = [];
      for (const step of result.actions) {
        if ("resize" in step.action)
          yield* resizeTerminal(terminal, step.action.resize.columns, step.action.resize.rows);
        yield* replayBytes(terminal, step.bytes);
        consumed += step.bytes.length;
        afterActions.push(terminalTranscript(terminal));
      }
      yield* replayBytes(terminal, result.output.slice(consumed));
      return { afterActions, final: terminalTranscript(terminal) };
    }),
  );
