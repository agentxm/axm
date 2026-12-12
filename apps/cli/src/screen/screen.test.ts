import { ask, canPrompt, waitForHandoff } from "./index.js";
import { describe, expect, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Terminal from "effect/Terminal";

import { nonInteractiveFlag } from "../cli-flags/non-interactive.js";
import { Output, outputState } from "./output.js";
import { makeTestOutputStreams } from "./streams.js";

import { Prompt } from "effect/cli";
const gate = Prompt.Confirm({ message: "Apply changes?", initial: false });

const makeLayer = (
  options: { readonly stderrIsTTY: boolean; readonly nonInteractive: boolean | undefined },
  onRead: () => void,
) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const keys = yield* Queue.make<Terminal.UserInput, Cause.Done>();
      const streams = makeTestOutputStreams({
        stdoutIsTTY: true,
        stderrIsTTY: options.stderrIsTTY,
      });
      const terminal = Layer.succeed(
        Terminal.Terminal,
        Terminal.make({
          size: Queue.unbounded<Terminal.Size, Cause.Done>().pipe(
            Effect.tap((queue) => Queue.offer(queue, { columns: 80, rows: 24 })),
            Effect.map(Queue.asDequeue),
          ),
          columns: Effect.succeed(80),
          rows: Effect.succeed(24),
          readInput: Effect.sync(() => {
            onRead();
            return Queue.asDequeue(keys);
          }),
          readLine: Effect.succeed(""),
          display: () => Effect.void,
        }),
      );

      // The screen reads the flags in the caller's context when asked, as the
      // runtime provides them, so they are merged alongside it.
      return Layer.provideMerge(
        outputState({
          colors: { stdout: false, stderr: false },
        }),
        Layer.mergeAll(
          streams.layer,
          terminal,
          Layer.succeed(nonInteractiveFlag, Option.fromUndefinedOr(options.nonInteractive)),
        ),
      );
    }),
  );

describe("Output interaction availability", () => {
  it.effect("answers canAsk false when the invocation is non-interactive", () =>
    Effect.gen(function* () {
      const screen = yield* Output;
      expect(yield* canPrompt(screen)).toBe(false);
    }).pipe(
      Effect.provide(makeLayer({ stderrIsTTY: true, nonInteractive: true }, () => undefined)),
      Effect.scoped,
    ),
  );

  it.effect("refuses a prompt when stderr cannot paint it", () => {
    let reads = 0;
    return Effect.gen(function* () {
      const screen = yield* Output;
      const failure = yield* ask(screen, gate, { message: "Approval required." }).pipe(Effect.flip);

      expect(failure).toMatchObject({
        code: "usage",
        detail: "Interactive prompt required: Approval required.",
      });
      expect(reads).toBe(0);
    }).pipe(
      Effect.provide(
        makeLayer({ stderrIsTTY: false, nonInteractive: false }, () => {
          reads += 1;
        }),
      ),
      Effect.scoped,
    );
  });

  it.effect("settling an interactive wait keeps caller resources alive", () =>
    Effect.gen(function* () {
      let released = false;
      const handoff = Effect.acquireRelease(Effect.succeed("ready"), () =>
        Effect.sync(() => {
          released = true;
        }),
      );
      yield* Effect.scoped(
        Effect.gen(function* () {
          const screen = yield* Output;
          const result = yield* waitForHandoff(
            screen,
            { subject: "review", label: "Review", detail: "review", status: "Waiting", brief: [] },
            handoff,
          );
          expect(result).toBe("ready");
          expect(released).toBe(false);
        }),
      );
      expect(released).toBe(true);
    }).pipe(
      Effect.provide(makeLayer({ stderrIsTTY: true, nonInteractive: false }, () => undefined)),
    ),
  );
});
