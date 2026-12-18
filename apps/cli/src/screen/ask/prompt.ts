import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import { Prompt } from "effect/cli";
import * as Effect from "effect/Effect";
import * as Terminal from "effect/Terminal";
import { systemError, isPlatformError } from "effect/PlatformError";
import { type Channels, type TerminalSize, OutputWriteFailed, write } from "../streams.js";
import { displayRows, displayWidth, truncateLine } from "../width.js";
import { QuestionCancelled } from "./question-cancelled.js";
import { tones, type Palette } from "../identity.js";

export const promptTheme = (
  colors: boolean,
  ascii: boolean,
  palette: Palette = "ansi",
): Prompt.Theme => {
  const defaults = Prompt.makeTheme({ colors: true });
  return {
    ...defaults,
    // Keep Effect's focus underline even when the terminal disables colour.
    ...(colors
      ? {
          primaryColor: tones.command[palette],
          mutedColor: tones.dim[palette],
          successColor: tones.ok[palette],
          submittedColor: tones.ok[palette],
          errorColor: tones.error[palette],
        }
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

/** Leave room for the hints, heading, wrapped bulk actions and validation. */
export const multiSelectOptions = (message: string, total: string, rows: number) => ({
  message,
  selectAll: `Select all ${total}`,
  selectNone: "Clear selection",
  inverseSelection: "Invert selection",
  maxPerPage: Math.max(1, rows - 6),
});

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

// Effect draws validation below a saved cursor and returns to the last choice.
// Count only rows up to that cursor. Erasing down also removes the validation.
const clearPicker = (frame: string, columns: number) => {
  const visible = frame.split("\u001b[s", 1)[0] ?? "";
  const rows = visible.split("\n").reduce((n, line) => n + displayRows(line, columns).length, 0);
  return "\r" + (rows > 1 ? `\u001b[${rows - 1}A` : "") + "\u001b[J";
};

/** Effect owns input, completion, validation, cursor restoration and scoped raw mode. */
export const runPrompt = <A>(
  prompt: Prompt.Prompt<A>,
  terminal: Terminal.Terminal,
  channels: Channels,
  size: Effect.Effect<TerminalSize>,
  theme: Prompt.Theme,
  picker?: { readonly help: string; readonly cancelled: Effect.Effect<string> },
) => {
  let frame = "";
  return Prompt.run(prompt).pipe(
    Effect.provideService(Prompt.Theme, theme),
    Effect.provideService(
      Terminal.Terminal,
      Terminal.make({
        ...terminal,
        columns: Effect.map(size, ({ columns }) => columns),
        rows: Effect.map(size, ({ rows }) => rows),
        display: (text) => {
          // Cursor restoration and bells are separate writes, not new frames.
          if (picker && text.includes("\n")) frame = text;
          return write(channels, "stderr", text).pipe(
            Effect.mapError((cause) =>
              systemError({ _tag: "Unknown", module: "Terminal", method: "display", cause }),
            ),
          );
        },
      }),
    ),
    Effect.provide([NodeFileSystem.layer, NodePath.layer]),
    Effect.catchTag("QuitError", () =>
      Effect.gen(function* () {
        const text = picker
          ? clearPicker(picker.help + frame, (yield* size).columns) + (yield* picker.cancelled)
          : "\nCancelled.\n";
        yield* write(channels, "stderr", text);
        return yield* new QuestionCancelled({ message: "Question cancelled." });
      }),
    ),
    // Prompt treats display failures as defects. Keep a failed channel typed at the CLI boundary.
    Effect.catchDefect((defect) =>
      isPlatformError(defect) && defect.reason.cause instanceof OutputWriteFailed
        ? Effect.fail(defect.reason.cause)
        : Effect.die(defect),
    ),
  );
};
