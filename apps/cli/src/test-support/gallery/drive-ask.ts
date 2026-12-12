// @effect-diagnostics unstableApiUsage:off — TestTerminal scripts the pinned Effect prompts.
import * as Effect from "effect/Effect";
import { Prompt } from "effect/cli";
import * as Terminal from "effect/Terminal";
import * as TestTerminal from "effect/testing/TestTerminal";
import * as Result from "effect/Result";
import { type KeyStep, type TerminalSize } from "@agentxm/test-support/key-steps";
import {
  makeTerminalReplay,
  replayBytes,
  terminalTranscript,
} from "@agentxm/test-support/terminal-replay";

/** Capture Effect's own prompt frames, including erased and wrapped lines. */
export const driveAsk = (
  prompt: Prompt.Prompt<unknown>,
  steps: ReadonlyArray<KeyStep>,
  size: TerminalSize,
) =>
  Effect.gen(function* () {
    const terminal = yield* TestTerminal.make(size);
    for (const step of steps) {
      if (step._tag !== "Press") return Result.fail("Use lab run for timed waits and resizing.");
      if (
        step.key.name === "" ||
        (step.key.char !== undefined &&
          step.key.char.length === 1 &&
          step.key.name.length === 1 &&
          !step.key.ctrl)
      )
        yield* terminal.inputText(step.key.char ?? step.key.name);
      else yield* terminal.inputKey(step.key.name, { ctrl: step.key.ctrl });
    }
    const result = yield* Prompt.run(prompt).pipe(
      Effect.provideService(Terminal.Terminal, terminal),
      Effect.result,
    );
    const replay = yield* makeTerminalReplay({ ...size, convertEol: true });
    const frames = [];
    // Effect's final display restores the cursor without changing the text.
    for (const chunk of (yield* terminal.output).slice(0, -1)) {
      yield* replayBytes(replay, chunk);
      frames.push({ after: steps[frames.length - 1], text: terminalTranscript(replay) });
    }
    const cancelled = steps.some(
      (step) =>
        step._tag === "Press" &&
        (step.key.name === "escape" || (step.key.ctrl && step.key.name === "c")),
    );
    return Result.succeed({ frames, result, cancelled });
  }).pipe(Effect.scoped);
