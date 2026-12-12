import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { expectTypeOf } from "vitest";

import { describeKeyStep, parseKeySteps, parseTerminalSize, type KeyStep } from "./key-steps.js";
import { ptyActionOf, replayPtyRun, type PtyAction, type PtyRunResult } from "./pty.js";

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
