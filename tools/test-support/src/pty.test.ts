import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schedule from "effect/Schedule";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { expectTypeOf } from "vitest";

import { describeKeyStep, parseKeySteps, parseTerminalSize, type KeyStep } from "./key-steps.js";
import { maxTerminalBytes } from "./pty-protocol.js";
import {
  ptyActionOf,
  ptyIsSupported,
  replayPtyRun,
  runUnderPtyEffect,
  type PtyAction,
  type PtyRunResult,
} from "./pty.js";

it("translates step scripts into waits, repeated key bytes and a resize", () => {
  const parsed = parseKeySteps("await:Ready,down*2,size:80x24");
  expectTypeOf(parsed).toEqualTypeOf<Result.Result<ReadonlyArray<KeyStep>, string>>();
  const steps = Result.getOrThrow(parsed);
  expect(steps.map(describeKeyStep)).toEqual(['await "Ready"', "down", "down", "size 80x24"]);
  expect(steps.map(ptyActionOf)).toEqual([
    { awaiting: "Ready" },
    { send: "\u001B[B" },
    { send: "\u001B[B" },
    { resize: { columns: 80, rows: 24 } },
  ]);
  expect(Option.isNone(parseTerminalSize("80x0"))).toBe(true);
  expect(Result.isFailure(parseKeySteps("down*0"))).toBe(true);
  expectTypeOf<{ send: number }>().not.toExtend<PtyAction>();
});

it.effect("replays action frames once and applies trailing output to the final screen", () =>
  Effect.gen(function* () {
    const bytes = "Ready";
    const run = {
      actions: [{ action: { awaiting: bytes }, matched: true, emitted: bytes, bytes }],
      output: bytes + "\r\u001B[2KDone",
    } as const;
    expectTypeOf<"localFlags">().not.toExtend<keyof PtyRunResult>();
    const frames = yield* replayPtyRun(run, 80, 24);
    expect(frames.afterActions).toEqual(["Ready"]);
    expect(frames.final).toBe("Done");
  }),
);

const subject = { runtime: "binary", path: process.execPath } as const;

it.live.skipIf(!ptyIsSupported)("captures terminal timing, first input and final bytes", () =>
  Effect.gen(function* () {
    const result = yield* runUnderPtyEffect(
      subject,
      [
        "-e",
        "process.stdout.write('Ready'); process.stdin.once('data', () => { process.stdout.write('Done'); process.stdin.pause() })",
      ],
      { firstInput: { awaiting: "Ready", send: "go\n" } },
    );
    expect(result).toMatchObject({
      timedOut: false,
      exitCode: 0,
      rawModeRestored: true,
      cursorRestored: true,
    });
    expect(result.firstByteMs).toBeGreaterThanOrEqual(0);
    expect(result.firstInputMs).toBeGreaterThanOrEqual(result.firstByteMs ?? 0);
    expect(result.transcript).toContain("Done");
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live.skipIf(!ptyIsSupported)("distinguishes a subject timeout from a harness failure", () =>
  Effect.gen(function* () {
    const result = yield* runUnderPtyEffect(subject, ["-e", "setInterval(() => {}, 1000)"], {
      exitTimeout: 200,
    });
    expect(result).toMatchObject({ timedOut: true, exitCode: null });
    const overflow = yield* runUnderPtyEffect(subject, [
      "-e",
      `process.stdout.write('x'.repeat(${maxTerminalBytes + 1}))`,
    ]).pipe(Effect.flip);
    expect(overflow.message).toContain("PTY output exceeded its byte limit");
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.live.skipIf(!ptyIsSupported)("reaps the PTY subject before interruption returns", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    const ready = path.join(root, "ready");
    const fiber = yield* runUnderPtyEffect(subject, [
      "-e",
      "process.on('SIGTERM', () => {}); require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)",
      ready,
    ]).pipe(Effect.forkChild);
    yield* fs
      .exists(ready)
      .pipe(
        Effect.repeat({ while: (exists) => !exists, schedule: Schedule.spaced("10 millis") }),
        Effect.timeout("5 seconds"),
      );
    const pid = Number(yield* fs.readFileString(ready));
    expect(pid).toBeGreaterThan(1);
    yield* Fiber.interrupt(fiber);
    expect(Exit.hasInterrupts(yield* Fiber.await(fiber))).toBe(true);
    expect(() => process.kill(pid, 0)).toThrow(expect.objectContaining({ code: "ESRCH" }));
  }).pipe(Effect.provide(NodeServices.layer)),
);
