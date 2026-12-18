/// <reference types="bun" />
/**
 * Bun-side pseudo-terminal driver, spawned by `pty.ts`.
 *
 * `Bun.Terminal` is the repository toolchain's pseudo-terminal and exists only
 * inside the Bun runtime, while the E2E suite runs under Node. This module is
 * that bridge: it reads one request on stdin, replays it against a
 * PTY-attached subprocess, and writes one JSON result to stdout. Its own
 * stdout carries nothing else — everything the subject writes goes to the PTY.
 *
 * The terminal is read after the subject has let go of it, so `c_lflag`
 * reports the state the subject left behind rather than the state it ran in.
 */

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as Clock from "effect/Clock";
import { Keys } from "./key-steps.js";
import * as Console from "effect/Console";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  decodePtyDriverRequest,
  encodePtyDriverResult,
  maxTerminalBytes,
  PtyDriverError,
  settleCapMs,
  visibleText,
  type PtyActionOutcome,
  type PtyDriverRequest,
  type PtyDriverResult,
} from "./pty-protocol.js";

// termios c_lflag on the two POSIX hosts supported by this driver.
const ISIG = process.platform === "linux" ? 0x1 : 0x80;
const quietMs = 150;
const pollMs = 25;

const run = Effect.fnUntraced(function* (request: PtyDriverRequest) {
  const command =
    request.subject.runtime === "binary"
      ? [request.subject.path, ...request.args]
      : [process.execPath, "run", request.subject.path, ...request.args];
  const clock = yield* Clock.Clock;
  const monotonicMs = () => Number(clock.monotonicTimeNanosUnsafe()) / 1_000_000;
  const overflow = yield* Deferred.make<never, PtyDriverError>();
  const decoder = new TextDecoder();
  let output = "";
  let received = 0;
  let firstByteMs: number | undefined;
  let firstInputMs: number | undefined;
  let started = 0;
  const timeline: Array<PtyDriverResult["timeline"][number]> = [];
  const mark = (actionIndex?: number) => {
    if (!request.captureTiming) return;
    if (timeline.length >= 16_384) {
      Deferred.doneUnsafe(
        overflow,
        Effect.fail(new PtyDriverError({ message: "PTY timeline exceeded its limit." })),
      );
      return;
    }
    timeline.push({
      atMs: monotonicMs() - started,
      offset: output.length,
      ...(actionIndex === undefined ? {} : { actionIndex }),
    });
  };
  const terminal = yield* Effect.acquireRelease(
    Effect.try({
      try: () =>
        new Bun.Terminal({
          cols: request.columns,
          rows: request.rows,
          data: (_, bytes) => {
            if (received > maxTerminalBytes) return;
            received += bytes.byteLength;
            if (received > maxTerminalBytes) {
              Deferred.doneUnsafe(
                overflow,
                Effect.fail(new PtyDriverError({ message: "PTY output exceeded its byte limit." })),
              );
              return;
            }
            if (bytes.length > 0) firstByteMs ??= monotonicMs() - started;
            output += decoder.decode(bytes, { stream: true });
            mark();
            if (
              request.firstInput &&
              firstInputMs === undefined &&
              visibleText(output).includes(request.firstInput.awaiting)
            ) {
              firstInputMs = monotonicMs() - started;
              send(request.firstInput.send);
            }
          },
        }),
      catch: () => new PtyDriverError({ message: "Could not open a pseudo-terminal." }),
    }),
    (terminal) => Effect.sync(() => terminal.close()),
  );
  const stop = (subject: Bun.Subprocess) =>
    Effect.promise(() => {
      if (subject.exitCode === null && subject.signalCode === null) subject.kill("SIGKILL");
      return subject.exited;
    });
  const subject = yield* Effect.acquireRelease(
    Effect.try({
      try: () => {
        // Keep startup timing independent of Effect runtime and terminal construction.
        started = monotonicMs();
        return Bun.spawn({ cmd: command, terminal, cwd: request.cwd, env: request.env });
      },
      catch: () => new PtyDriverError({ message: "Could not launch the PTY subject." }),
    }),
    stop,
  );

  // A direct PTY child has no foreground process group to receive a
  // terminal-generated signal. In raw mode the prompt owns the byte instead.
  const send = (sequence: string): void => {
    if (sequence === Keys.interrupt.sequence && (terminal.localFlags & ISIG) !== 0) {
      if (subject.exitCode === null && subject.signalCode === null) subject.kill("SIGINT");
    } else terminal.write(sequence);
  };

  const exited = subject.exited.then((code) => ({ code, atMs: monotonicMs() - started }));
  let interrupted = false;
  const marker = request.interruptOnFile;
  if (marker) {
    yield* Effect.forkScoped(
      Effect.gen(function* () {
        while (subject.exitCode === null && subject.signalCode === null) {
          if (yield* Effect.promise(() => Bun.file(marker).exists())) {
            if (subject.exitCode === null && subject.signalCode === null) {
              subject.kill("SIGINT");
              interrupted = true;
            }
            return;
          }
          yield* Effect.sleep(pollMs);
        }
      }),
    );
  }
  let reported = 0;
  let awaitedThrough = 0;
  const takeEmitted = () => {
    const emitted = output.slice(reported);
    reported = output.length;
    return { emitted: visibleText(emitted), bytes: emitted };
  };
  const awaitText = Effect.fnUntraced(function* (text: string) {
    const deadline = monotonicMs() + request.awaitTimeoutMs;
    const matches = () => visibleText(output.slice(awaitedThrough)).includes(text);
    while (monotonicMs() < deadline) {
      if (matches()) return true;
      if (subject.exitCode !== null || subject.signalCode !== null) {
        // Allow the final output to arrive before deciding an await cannot match.
        yield* Effect.sleep(quietMs);
        return matches();
      }
      yield* Effect.sleep(pollMs);
    }
    return false;
  });
  const settle = Effect.gen(function* () {
    const cap = monotonicMs() + settleCapMs;
    let seen = output.length;
    let quietUntil = monotonicMs() + quietMs;
    while (monotonicMs() < cap && monotonicMs() < quietUntil) {
      yield* Effect.sleep(pollMs);
      if (output.length !== seen) {
        seen = output.length;
        quietUntil = monotonicMs() + quietMs;
      }
    }
  });

  const interact = Effect.gen(function* () {
    const actions: Array<PtyActionOutcome> = [];
    for (const action of request.actions) {
      if ("awaiting" in action) {
        const matched = yield* awaitText(action.awaiting);
        mark(actions.length);
        if (matched) {
          awaitedThrough = output.length;
          // The awaited text may precede the rest of the repaint.
          yield* settle;
        }
        actions.push({ action, matched, ...takeEmitted() });
        if (!matched) break;
        continue;
      }
      mark(actions.length);
      if (request.captureTiming && (subject.exitCode !== null || subject.signalCode !== null)) {
        actions.push({ action, matched: false, ...takeEmitted() });
        break;
      }
      if ("resize" in action) {
        terminal.resize(action.resize.columns, action.resize.rows);
        // No shell establishes a foreground process group for this direct child.
        if (subject.exitCode === null && subject.signalCode === null) subject.kill("SIGWINCH");
      } else send(action.send);
      yield* settle;
      actions.push({ action, matched: true, ...takeEmitted() });
    }
    const exit = yield* Effect.promise(() => exited).pipe(
      Effect.timeoutOption(actions.some((a) => !a.matched) ? 100 : request.exitTimeoutMs),
    );
    if (Option.isNone(exit)) yield* stop(subject);
    // Observe terminal flags after the subject has let go and its last bytes arrived.
    yield* Effect.sleep(100);
    output += decoder.decode();
    return {
      ...(firstByteMs === undefined ? {} : { firstByteMs }),
      ...(firstInputMs === undefined ? {} : { firstInputMs }),
      exitCode: Option.isSome(exit) ? exit.value.code : null,
      exitMs: (yield* Effect.promise(() => exited)).atMs,
      drainMs: monotonicMs() - started,
      timeline,
      interrupted,
      signal: subject.signalCode,
      timedOut: Option.isNone(exit),
      output,
      actions,
      localFlags: terminal.localFlags,
    } satisfies PtyDriverResult;
  });
  return yield* Effect.raceFirst(interact, Deferred.await(overflow));
}, Effect.scoped);

const main = Effect.gen(function* () {
  const input = yield* Effect.tryPromise(() => Bun.stdin.text());
  const request = yield* decodePtyDriverRequest(input);
  const result = yield* run(request);
  const encoded = yield* encodePtyDriverResult(result);
  yield* Effect.tryPromise(() => Bun.write(Bun.stdout, encoded));
});

NodeRuntime.runMain(
  main.pipe(
    Effect.tapError((error) =>
      Console.error(
        error instanceof PtyDriverError ? error.message : "PTY driver protocol failure.",
      ),
    ),
  ),
  { disableErrorReporting: true },
);
