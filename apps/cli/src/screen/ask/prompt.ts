import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Prompt } from "effect/cli";
import * as Effect from "effect/Effect";
import * as Terminal from "effect/Terminal";
import { systemError, isPlatformError } from "effect/PlatformError";
import { type Channels, type TerminalSize, OutputWriteFailed, write } from "../streams.js";
import { displayWidth, truncateLine } from "../width.js";
import { QuestionCancelled } from "./question-cancelled.js";

export const promptTheme = (colors: boolean, ascii: boolean): Prompt.Theme => {
  const defaults = Prompt.makeTheme({ colors: true });
  return {
    ...defaults,
    // Keep Effect's focus underline even when the terminal disables colour.
    ...(colors
      ? { submittedColor: defaults.successColor }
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
      : {
          prefix: "◆",
          tick: "✔",
          checkboxOn: "●",
          checkboxOff: "○",
          descriptionSeparator: "— ",
        }),
  };
};

/** Effect puts two bulk actions before the first selectable row. */
export const multiSelectOptions = (message: string, total: string, rows: number) => ({
  message,
  selectAll: `Select all ${total}`,
  selectNone: "Clear selection",
  inverseSelection: "Invert selection",
  maxPerPage: Math.max(3, rows - 6),
});

export const multiSelectHelp = (theme: Prompt.Theme) =>
  `${theme.arrowUp}${theme.arrowDown} Move | Space Toggle | Enter Continue | Esc Cancel`;

const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

/** Leave one cell free so focusing a long description never pushes the next choice down. */
export const choiceDescription = (
  title: string,
  text: string,
  columns: number,
  theme: Prompt.Theme,
) => {
  const prefix = `${theme.arrowDown} ${theme.checkboxOff} ${title} ${theme.descriptionSeparator}`;
  const remaining = columns - displayWidth(prefix) - 1;
  if (remaining < 4) return "";
  const line = text.replace(/[\s\p{Cc}]+/gu, " ").trim();
  const first = sentences.segment(line).containing(0)?.segment.trim() ?? line;
  return truncateLine(first, remaining, theme.ellipsis);
};

/** Effect owns input, completion, validation, cursor restoration and scoped raw mode.
 * Only change the display destination. A piped result must never contain a prompt.
 */
export const runPrompt = <A>(
  prompt: Prompt.Prompt<A>,
  terminal: Terminal.Terminal,
  channels: Channels,
  size: Effect.Effect<TerminalSize>,
  theme: Prompt.Theme,
) =>
  Prompt.run(prompt).pipe(
    Effect.provideService(Prompt.Theme, theme),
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
