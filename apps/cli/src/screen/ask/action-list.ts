import * as Effect from "effect/Effect";
import { Prompt } from "effect/cli";
import * as Terminal from "effect/Terminal";
import { truncateLine } from "../width.js";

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
      const limit = Math.max(1, height - 3);
      const start = Math.max(
        0,
        Math.min(rows.length - limit, state.cursor - Math.floor(limit / 2)),
      );
      const selected = rows[state.cursor];
      return [
        `${title} (${String(state.cursor + 1)}/${String(rows.length)})`,
        ...rows.slice(start, start + limit).map((row, offset) => {
          const index = start + offset;
          const action = state.choices[index] ?? row.recommended;
          return `${index === state.cursor ? ">" : " "} ${action.padEnd(7)} ${row.title}  ${row.detail}`;
        }),
        selected?.detail ?? "",
        "Up/down move | Left/right change | Enter review | Esc cancel",
      ]
        .map((line) => truncateLine(line, width))
        .join("\n");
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
