import { CliOutput } from "effect/cli";

const terminalFormattingPattern =
  // eslint-disable-next-line no-control-regex -- width must ignore terminal CSI and OSC sequences.
  /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\))/gu;

const ESCAPE = "\u001b";
const RESET = `${ESCAPE}[0m`;
const LINK_OPEN = `${ESCAPE}]8;;`;
const LINK_CLOSE = `${LINK_OPEN}${ESCAPE}\\`;
const DEFAULT_ELLIPSIS = "…";

export const stripTerminalFormatting = (value: string): string =>
  value.replace(terminalFormattingPattern, "");

// Effect understands grapheme widths and SGR. OSC 8 link targets occupy no cells.
export const displayWidth = (value: string): number =>
  CliOutput.displayWidth(stripTerminalFormatting(value));

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const graphemes = (value: string) =>
  Array.from(segmenter.segment(value), ({ segment }) => segment);

function* tokens(value: string) {
  let start = 0;
  for (const match of value.matchAll(terminalFormattingPattern)) {
    yield* graphemes(value.slice(start, match.index));
    yield match[0];
    start = match.index + match[0].length;
  }
  yield* graphemes(value.slice(start));
}

/**
 * Shorten a painted line to `width` cells, keeping its terminal formatting and
 * marking the cut with an ellipsis. Styling and hyperlinks the line opened are
 * closed at the cut, because the sequences that would have closed them are
 * gone. A line already within the width is returned untouched.
 */
export const truncateLine = (value: string, width: number, ellipsis = DEFAULT_ELLIPSIS): string => {
  if (width <= 0) return "";
  if (displayWidth(value) <= width) return value;
  if (width <= displayWidth(ellipsis)) return takeDisplayStart(ellipsis, width);
  const limit = width - displayWidth(ellipsis);
  let kept = "";
  let used = 0;
  let styled = false;
  let linked = false;
  for (const token of tokens(value)) {
    if (token.startsWith(ESCAPE)) {
      kept += token;
      if (token.startsWith(LINK_OPEN)) linked = token !== LINK_CLOSE;
      else styled = true;
      continue;
    }
    const size = CliOutput.displayWidth(token);
    if (used + size > limit) break;
    kept += token;
    used += size;
  }
  return `${kept}${ellipsis}${linked ? LINK_CLOSE : ""}${styled ? RESET : ""}`;
};

/** A cursor-addressed viewer must lay out the terminal's natural overflow itself.
 * Render long copy targets as plain text so scrolling never leaves a partial link open.
 */
export const displayRows = (value: string, width: number): ReadonlyArray<string> => {
  if (displayWidth(value) <= width) return [value];
  const rows: Array<string> = [];
  let row = "";
  let cells = 0;
  for (const grapheme of graphemes(stripTerminalFormatting(value))) {
    const size = CliOutput.displayWidth(grapheme);
    if (cells > 0 && cells + size > width) {
      rows.push(row);
      row = "";
      cells = 0;
    }
    row += grapheme;
    cells += size;
  }
  return [...rows, row];
};

export const padDisplay = (
  value: string,
  width: number,
  align: "left" | "right" = "left",
): string => {
  const padding = " ".repeat(Math.max(0, width - displayWidth(value)));
  return align === "right" ? `${padding}${value}` : `${value}${padding}`;
};

/** The longest prefix of `value` no wider than `width`, never splitting a grapheme. */
const takeDisplayStart = (value: string, width: number): string => {
  let result = "";
  let used = 0;
  for (const grapheme of graphemes(stripTerminalFormatting(value))) {
    const size = CliOutput.displayWidth(grapheme);
    if (used + size > width) break;
    result += grapheme;
    used += size;
  }
  return result;
};
