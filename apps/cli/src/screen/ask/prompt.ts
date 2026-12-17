import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Prompt } from "effect/cli";
import * as Effect from "effect/Effect";
import * as Terminal from "effect/Terminal";
import { systemError, isPlatformError } from "effect/PlatformError";
import { type Channels, type TerminalSize, OutputWriteFailed, write } from "../streams.js";
import { QuestionCancelled } from "./question-cancelled.js";

/** Leave room for the question, wrapped details and validation. Effect adds two bulk actions. */
export const multiSelectOptions = (message: string, rows: number) => ({
  message: `${message}  (Space toggles, Enter submits)`,
  inverseSelection: "Invert",
  maxPerPage: Math.max(3, rows - 6),
});

export const promptTheme = (colors: boolean, ascii: boolean) =>
  Prompt.makeTheme({
    // MultiSelect marks focus only with underline. Preserve it on a monochrome
    // terminal so Select All and Inverse Selection remain distinguishable.
    colors: true,
    ...(colors
      ? {}
      : { primaryColor: "", mutedColor: "", successColor: "", errorColor: "", submittedColor: "" }),
    ...(ascii
      ? {
          pointer: ">",
          pointerSmall: ">",
          ellipsis: "...",
          tick: "+",
          arrowUp: "^",
          arrowDown: "v",
          checkboxOn: "[x]",
          checkboxOff: "[ ]",
        }
      : {}),
  });

/** Effect owns input, completion, validation, cursor restoration and scoped raw mode.
 * Only change the display destination. A piped result must never contain a prompt.
 */
export const runPrompt = <A>(
  prompt: Prompt.Prompt<A>,
  terminal: Terminal.Terminal,
  channels: Channels,
  size: Effect.Effect<TerminalSize>,
  colors: boolean,
  ascii: boolean,
) =>
  Prompt.run(prompt).pipe(
    Effect.provideService(Prompt.Theme, promptTheme(colors, ascii)),
    Effect.provideService(
      Terminal.Terminal,
      Terminal.make({
        ...terminal,
        columns: Effect.map(size, ({ columns }) => columns),
        rows: Effect.map(size, ({ rows }) => rows),
        display: (text) =>
          write(channels, "stderr", text).pipe(
            Effect.mapError((cause) =>
              systemError({ _tag: "Unknown", module: "Terminal", method: "display", cause }),
            ),
          ),
      }),
    ),
    Effect.provide([NodeFileSystem.layer, NodePath.layer]),
    Effect.catchTag("QuitError", () =>
      write(channels, "stderr", "\nCancelled.\n").pipe(
        Effect.andThen(Effect.fail(new QuestionCancelled({ message: "Question cancelled." }))),
      ),
    ),
    // Prompt treats display failures as defects. Keep a failed channel typed at the CLI boundary.
    Effect.catchDefect((defect) =>
      isPlatformError(defect) && defect.reason.cause instanceof OutputWriteFailed
        ? Effect.fail(defect.reason.cause)
        : Effect.die(defect),
    ),
  );
