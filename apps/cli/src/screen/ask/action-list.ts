import * as Effect from "effect/Effect";
import { Prompt } from "effect/cli";
import * as Terminal from "effect/Terminal";
import { keyHints, paintText } from "../paint-text.js";
import { asciiGlyphs, unicodeGlyphs } from "../glyphs.js";
import { RESET, spaces } from "../paint-kit.js";
import { displayRows, displayWidth, truncateLine } from "../width.js";

interface ActionRow<A extends string> {
  readonly title: string;
  readonly detail: string;
  readonly actions: ReadonlyArray<A>;
  readonly recommended: A;
}

interface Selection<A extends string> {
  readonly cursor: number;
  readonly choices: ReadonlyArray<A>;
}

/**
 * Prompt for a choice on each row while keeping the focused row in view.
 * Supply at least one row, with its recommended action among the choices.
 */
export const actionList = <A extends string>(title: string, rows: ReadonlyArray<ActionRow<A>>) => {
  const frame = (state: Selection<A>) =>
    Effect.gen(function* () {
      const terminal = yield* Terminal.Terminal;
      const width = (yield* terminal.columns) - 1;
      const height = yield* terminal.rows;
      const theme = yield* Prompt.Theme;
      const ascii = theme.arrowUp === "^";
      const hints = paintText(
        [
          keyHints([
            ...(rows.length > 1 ? [`${theme.arrowUp}${theme.arrowDown} Move`] : []),
            ...((rows[state.cursor]?.actions.length ?? 0) > 1
              ? [ascii ? "<> Change" : "←→ Change"]
              : []),
            "Enter review",
            "Esc cancel",
          ]),
        ],
        { width, colors: false, glyphs: ascii ? asciiGlyphs : unicodeGlyphs },
      );
      const selected = rows[state.cursor];
      if (!selected) return "";
      const action = (index: number, row: ActionRow<A>) =>
        (state.choices[index] ?? row.recommended).padEnd(7);
      const focus = `${theme.pointer} ${action(state.cursor, selected)} `;
      const accent =
        theme.colors && theme.primaryColor ? theme.primaryColor + focus + RESET : focus;
      const available = Math.max(1, height - hints.length);
      // Reveal the full subject when it fits without displacing the heading, detail or keys.
      const inset = displayWidth(focus);
      const subject = width > inset ? displayRows(selected.title, width - inset) : [];
      const expand = subject.length > 1 && subject.length + 2 <= available;
      const limit = Math.max(1, available - 2 - (expand ? subject.length - 1 : 0));
      const start = Math.max(
        0,
        Math.min(rows.length - limit, state.cursor - Math.floor(limit / 2)),
      );
      const lines = [
        ...(available < 2
          ? []
          : [
              rows.length === 1
                ? title
                : `${title} (${String(state.cursor + 1)}/${String(rows.length)})`,
            ]),
        ...rows.slice(start, start + limit).flatMap((row, offset) => {
          const index = start + offset;
          if (index === state.cursor && expand)
            return subject.map((part, i) => (i === 0 ? accent : spaces(inset)) + part);
          const prefix = index === state.cursor ? accent : `  ${action(index, row)} `;
          return [
            index === state.cursor && available >= 3
              ? `${prefix}${row.title}`
              : `${prefix}${row.title}  ${row.detail}`,
          ];
        }),
        ...(available < 3 ? [] : [selected.detail]),
      ];
      return [...lines.map((line) => truncateLine(line, width, theme.ellipsis)), ...hints].join(
        "\n",
      );
    });
  return Prompt.Custom<Selection<A>, ReadonlyArray<A> | undefined>(
    { cursor: 0, choices: rows.map((row) => row.recommended) },
    {
      render: (state, action) =>
        action._tag === "Beep"
          ? Effect.succeed("")
          : action._tag === "Submit"
            ? Effect.succeed(action.value === undefined ? "Cancelled.\n" : "")
            : frame(state),
      clear: (state) =>
        Effect.map(
          frame(state),
          (text) => `\r\u001b[${String(text.split("\n").length - 1)}A\u001b[J`,
        ),
      process: ({ key }, state) =>
        Effect.sync((): Prompt.Action<Selection<A>, ReadonlyArray<A> | undefined> => {
          const { cursor, choices } = state;
          switch (key.name) {
            case "escape":
              return { _tag: "Submit", value: undefined };
            case "enter":
            case "return":
              return { _tag: "Submit", value: choices };
            case "up":
            case "down":
              return {
                _tag: "NextFrame",
                state: {
                  choices,
                  cursor: (cursor + (key.name === "up" ? -1 : 1) + rows.length) % rows.length,
                },
              };
            case "left":
            case "right": {
              const row = rows[cursor];
              if (row === undefined || row.actions.length < 2) return { _tag: "Beep" };
              const index = row.actions.indexOf(choices[cursor] ?? row.recommended);
              const next =
                row.actions[
                  (index + (key.name === "left" ? -1 : 1) + row.actions.length) % row.actions.length
                ];
              if (next === undefined) return { _tag: "Beep" };
              return {
                _tag: "NextFrame",
                state: {
                  cursor,
                  choices: choices.map((value, i) => (i === cursor ? next : value)),
                },
              };
            }
            default:
              return { _tag: "Beep" };
          }
        }),
    },
  );
};
