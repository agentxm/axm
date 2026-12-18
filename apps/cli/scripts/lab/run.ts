/**
 * The CLI itself under a pseudo-terminal, from source, for looking at a whole
 * flow while it is being changed.
 *
 * The run gets an empty home and an empty workspace unless they are named, so
 * a command that writes cannot reach this repository or a real profile. It
 * replays a key-step script and prints the screen a person would see after
 * the last step, or after every step. It is a review aid, not evidence:
 * nothing asserts on it.
 */

import { fileURLToPath } from "node:url";

import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { describeKeyStep, type KeyStep } from "@agentxm/test-support/key-steps";
import {
  ptyActionOf,
  ptyIsSupported,
  replayPtyRun,
  runUnderPtyEffect,
} from "@agentxm/test-support/pty";

import type { TerminalSize } from "@agentxm/test-support/key-steps";

import { userError } from "./shared.js";

/** Launch Bun directly so resize, signals and exit status belong to AXM. */
export const sourceCli = {
  runtime: "binary",
  path: process.execPath,
} as const;
export const sourceArgs = (args: readonly string[]) => [
  "--conditions=axm-source",
  fileURLToPath(new URL("../../src/main.ts", import.meta.url)),
  ...args,
];

/** Run the source CLI under a pseudo-terminal and print what it showed. */
export const runUnderTerminal = (options: {
  readonly size: TerminalSize;
  readonly plain: boolean;
  readonly ascii: boolean;
  readonly steps: ReadonlyArray<KeyStep>;
  readonly frames: boolean;
  readonly workspace: string | undefined;
  readonly home: string | undefined;
  readonly cliArguments: ReadonlyArray<string>;
}) =>
  Effect.gen(function* () {
    if (!ptyIsSupported)
      return yield* userError(`No pseudo-terminal is available on ${process.platform}.`);
    if (options.cliArguments.length === 0)
      return yield* userError(
        "Name the axm arguments to run after `--`, such as `lab run -- list`.",
      );
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const home = options.home ?? (yield* fs.makeTempDirectoryScoped({ prefix: "axm-lab-home-" }));
    const workspace =
      options.workspace ?? (yield* fs.makeTempDirectoryScoped({ prefix: "axm-lab-workspace-" }));
    // Replay captures visible text, including any emoji the real terminal would show.
    const parentEnv = { ...process.env };
    if (options.plain) {
      delete parentEnv["FORCE_COLOR"];
      parentEnv["NO_COLOR"] = "1";
    }
    if (options.ascii) parentEnv["AXM_ASCII"] = "1";
    const result = yield* runUnderPtyEffect(sourceCli, sourceArgs(options.cliArguments), {
      columns: options.size.columns,
      rows: options.size.rows,
      cwd: path.resolve(workspace),
      actions: options.steps.map(ptyActionOf),
      // A run is read at its last step; it does not wait for the command to end.
      exitTimeout: options.steps.length === 0 ? 15_000 : 1_500,
      env: {
        ...parentEnv,
        HOME: path.resolve(home),
        AXM_USER_HOME: path.resolve(home),
        CI: "",
        AXM_TELEMETRY: "0",
        AXM_NO_UPDATE_CHECK: "1",
        TERM: "xterm-256color",
      },
    });
    const frames = yield* replayPtyRun(result, options.size.columns, options.size.rows);
    if (options.frames) {
      // Each step is one action, and the driver stops at the first wait that
      // is never shown, so the frames cover the steps up to that one.
      for (const [index, step] of options.steps.slice(0, frames.afterActions.length).entries()) {
        yield* Console.log(`── after ${describeKeyStep(step)}`);
        yield* Console.log(frames.afterActions[index] ?? "");
        yield* Console.log("");
      }
    }
    if (!options.frames || (!result.timedOut && frames.final !== frames.afterActions.at(-1))) {
      if (options.frames) yield* Console.log("── final");
      yield* Console.log(
        result.timedOut ? (frames.afterActions.at(-1) ?? frames.final) : frames.final,
      );
    }
    if (result.timedOut) yield* Console.error("Partial capture — stopped before command exit.");
    const unmatched = result.actions.findIndex((step) => !step.matched);
    const neverShown = options.steps[unmatched];
    if (neverShown !== undefined)
      return yield* userError(`Never shown: ${describeKeyStep(neverShown)}`);
  }).pipe(Effect.scoped);
