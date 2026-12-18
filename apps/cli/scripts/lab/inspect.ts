import * as Effect from "effect/Effect";
import * as Console from "effect/Console";
import * as Stream from "effect/Stream";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import { ChildProcess } from "effect/process";
import { describeKeyStep, type KeyStep, type TerminalSize } from "@agentxm/test-support/key-steps";
import { runUnderPtyEffect, ptyActionOf, type PtyRunResult } from "@agentxm/test-support/pty";
import {
  makeTerminalReplay,
  replayBytes,
  resizeTerminal,
  terminalTranscript,
} from "@agentxm/test-support/terminal-replay";
import { sourceCli, sourceArgs } from "./run.js";
import type { Subject } from "./fixture.js";
import { userError } from "./shared.js";

import { timing, ms } from "../../src/test-support/lab/observations.js";

export interface Review {
  readonly inspect: "tty" | "pipes" | "direct";
  readonly steps: readonly KeyStep[];
  readonly size: TerminalSize;
  readonly frames: boolean;
}

const terminalReport = (result: PtyRunResult, review: Review) =>
  Effect.scoped(
    Effect.gen(function* () {
      const terminal = yield* makeTerminalReplay({ ...review.size, convertEol: false });
      const changes: number[] = [];
      let screen = "";
      let offset = 0;
      let frameBudget = 256_000;
      yield* Console.log(
        `── Terminal ${String(review.size.columns)}×${String(review.size.rows)} · combined streams`,
      );
      for (const point of result.timeline) {
        const action =
          point.actionIndex === undefined ? undefined : review.steps[point.actionIndex];
        const matched =
          point.actionIndex !== undefined && result.actions[point.actionIndex]?.matched;
        if (action?._tag === "Resize" && matched)
          yield* resizeTerminal(terminal, action.size.columns, action.size.rows);
        if (action && point.actionIndex !== undefined)
          yield* Console.log(
            ms(point.atMs) +
              "  " +
              describeKeyStep(action) +
              (action._tag === "Await"
                ? matched
                  ? " matched"
                  : " missed"
                : matched
                  ? " sent"
                  : " unsent"),
          );
        if (point.offset === offset && !action) continue;
        yield* replayBytes(terminal, result.output.slice(offset, point.offset));
        offset = point.offset;
        const current = terminalTranscript(terminal, { preserveWraps: true });
        if (current === screen) continue;
        changes.push(point.atMs);
        screen = current;
        if (review.frames && frameBudget > 0) {
          frameBudget -= screen.length;
          yield* Console.log("── " + ms(point.atMs) + "\n" + screen);
          if (frameBudget <= 0) yield* Console.log("Remaining intermediate frames omitted.");
        }
      }
      yield* replayBytes(terminal, result.output.slice(offset));
      yield* Console.log(
        "── Final screen and scrollback\n" + terminalTranscript(terminal, { preserveWraps: true }),
      );
      yield* Console.log("Visible changes  " + (changes.map(ms).join(", ") || "none"));
      yield* Console.log(timing(changes, result.exitMs, result.firstByteMs));
      yield* Console.log(
        `Capture drained ${ms(result.drainMs)} · canonical mode and echo restored ${String(result.rawModeRestored)} · cursor restored ${String(result.cursorRestored)}`,
      );
    }),
  );

const parseStatus = (body: string, lines: boolean) => {
  if (!body.trim()) return "empty";
  try {
    for (const text of lines ? body.trim().split("\n") : [body]) JSON.parse(text);
    return lines ? "valid JSON lines" : "valid JSON";
  } catch {
    return "invalid JSON";
  }
};

export const execute = (
  subject: Subject,
  args: readonly string[],
  review: Review,
  interruptOnFile?: string,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      if (review.inspect === "tty") {
        const result = yield* runUnderPtyEffect(sourceCli, sourceArgs(args), {
          ...(interruptOnFile ? { interruptOnFile } : {}),
          ...review.size,
          cwd: subject.cwd,
          env: { ...subject.env, TERM: "xterm-256color" },
          captureTiming: true,
          actions: review.steps.map(ptyActionOf),
          awaitTimeout: 10_000,
          exitTimeout: 45_000,
        }).pipe(Effect.mapError((error) => userError("Lab capture incomplete — " + error.message)));
        yield* terminalReport(result, review);
        const unmatched = result.actions.findIndex((step) => !step.matched);
        return {
          interrupted: result.interrupted,
          code: result.exitCode,
          signal: result.signal,
          output: result.transcript,
          incomplete:
            unmatched >= 0
              ? "unmatched step " + String(unmatched + 1)
              : result.timedOut
                ? "exit deadline exceeded"
                : undefined,
        };
      }
      const pipes = review.inspect === "pipes";
      const start = performance.now();
      const child = yield* ChildProcess.make(sourceCli.path, sourceArgs(args), {
        ...subject,
        extendEnv: false,
        detached: false,
        stdin: pipes ? "ignore" : "inherit",
        stdout: pipes ? "pipe" : "inherit",
        stderr: pipes ? "pipe" : "inherit",
        forceKillAfter: "3 seconds",
      });
      let interrupted = false;
      if (interruptOnFile) {
        const fs = yield* FileSystem.FileSystem;
        yield* Effect.forkScoped(
          Effect.gen(function* () {
            while (yield* child.isRunning) {
              if (yield* fs.exists(interruptOnFile)) {
                interrupted = true;
                yield* child.kill({ killSignal: "SIGINT", forceKillAfter: "5 seconds" });
                return;
              }
              yield* Effect.sleep(25);
            }
          }),
        );
      }
      const times: number[] = [];
      const arrivals = { stdout: new Array<number>(), stderr: new Array<number>() };
      const read = <E>(channel: keyof typeof arrivals, stream: Stream.Stream<Uint8Array, E>) => {
        let bytes = 0;
        return stream.pipe(
          Stream.tap((chunk) => {
            bytes += chunk.byteLength;
            if (bytes > 4 * 1024 * 1024 || times.length >= 16384)
              return Effect.fail(userError("Incomplete capture — pipe output exceeded limit."));
            const elapsed = performance.now() - start;
            times.push(elapsed);
            arrivals[channel].push(elapsed);
            return Effect.void;
          }),
          Stream.decodeText(),
          Stream.mkString,
        );
      };
      const status = child.exitStatus.pipe(
        Effect.map((exit) => ({ exit, at: performance.now() - start })),
      );
      const result = pipes
        ? yield* Effect.all(
            { status, stdout: read("stdout", child.stdout), stderr: read("stderr", child.stderr) },
            { concurrency: 3 },
          ).pipe(Effect.timeoutOption("45 seconds"))
        : Option.some({ status: yield* status, stdout: "", stderr: "" });
      if (Option.isNone(result))
        return {
          interrupted,
          code: null,
          signal: null,
          output: "",
          incomplete: "pipe deadline exceeded",
        };
      const {
        stdout,
        stderr,
        status: { exit, at },
      } = result.value;
      if (pipes) {
        for (const channel of ["stdout", "stderr"] as const) {
          const body = channel === "stdout" ? stdout : stderr;
          const parse = args.includes("--json")
            ? " · " + parseStatus(body, channel === "stderr")
            : "";
          yield* Console.log("── " + channel + parse + "\n" + body);
          yield* Console.log(
            channel + " arrivals  " + timing(arrivals[channel], at, arrivals[channel][0]),
          );
        }
        yield* Console.log("Both pipes  " + timing(times, at, times[0]));
      }
      return {
        interrupted,
        code: exit._tag === "Exited" ? Number(exit.code) : null,
        signal: exit._tag === "Signaled" ? exit.signal : null,
        output: stderr,
        incomplete: undefined,
      };
    }),
  );
