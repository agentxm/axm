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
const graphemes = (value: string) => Array.from(segmenter.segment(value), ({ segment }) => segment);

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

export const padDisplay = (
  value: string,
  width: number,
  align: "left" | "right" = "left",
): string => {
  const padding = " ".repeat(Math.max(0, width - displayWidth(value)));
  return align === "right" ? `${padding}${value}` : `${value}${padding}`;
};

/** The longest prefix of `value` no wider than `width`, never splitting a grapheme. */
export const takeDisplayStart = (value: string, width: number): string => {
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

/** The longest suffix of `value` no wider than `width`, never splitting a grapheme. */
export const takeDisplayEnd = (value: string, width: number): string => {
  let result = "";
  let used = 0;
  const clusters = graphemes(stripTerminalFormatting(value));
  for (let index = clusters.length - 1; index >= 0; index -= 1) {
    const grapheme = clusters[index] ?? "";
    const size = CliOutput.displayWidth(grapheme);
    if (used + size > width) break;
    result = `${grapheme}${result}`;
    used += size;
  }
  return result;
};

/**
 * Where a value gives way when it is wider than its column: `"end"` keeps the
 * start, `"middle"` keeps both ends. A name shortens in the middle so its
 * scope and its last path segment — the parts that tell two names apart —
 * both survive.
 */
export type TruncateMode = "end" | "middle";

const SEPARATOR = "/";

/** The shortest scope worth keeping: the sigil and one character of the name. */
const MIN_SCOPE = 2;

/**
 * Shorten a path-like name from its middle. The scope gives way first, because
 * every later segment says something a reader needs: the type segment is what
 * tells `@acme/skills/docs` from `@acme/knowledge/docs`
 * (`@acme-ent…/knowledge/docs`). Where even a shortened scope leaves no room,
 * whole segments go instead, keeping the scope and as many trailing segments
 * as fit (`@acme-enterprise/…/soc2-review`), and once the scope itself no
 * longer fits, the last segment — the part that tells two names apart — keeps
 * what is left. Undefined when the value is one segment, or too narrow for
 * even the last one.
 */
const shortenPath = (value: string, width: number, ellipsis: string): string | undefined => {
  const [first, ...rest] = value.split(SEPARATOR);
  if (first === undefined || rest.length === 0) return undefined;
  const everyLaterSegment = `${SEPARATOR}${rest.join(SEPARATOR)}`;
  const scopeRoom = width - displayWidth(everyLaterSegment) - displayWidth(ellipsis);
  if (scopeRoom >= MIN_SCOPE) {
    const scope = takeDisplayStart(first, scopeRoom);
    if (displayWidth(scope) >= MIN_SCOPE) return `${scope}${ellipsis}${everyLaterSegment}`;
  }
  for (let kept = rest.length - 1; kept >= 1; kept -= 1) {
    const candidate = `${first}${SEPARATOR}${ellipsis}${SEPARATOR}${rest.slice(rest.length - kept).join(SEPARATOR)}`;
    if (displayWidth(candidate) <= width) return candidate;
  }
  const tail = `${ellipsis}${SEPARATOR}${rest[rest.length - 1] ?? ""}`;
  const head = takeDisplayStart(value, width - displayWidth(tail));
  return head.length === 0 ? undefined : `${head}${tail}`;
};

export const truncateDisplay = (
  value: string,
  width: number,
  mode: TruncateMode = "end",
  ellipsis = DEFAULT_ELLIPSIS,
): string => {
  if (width <= 0) return "";
  if (displayWidth(value) <= width) return value;
  const ellipsisWidth = displayWidth(ellipsis);
  if (width <= ellipsisWidth) return takeDisplayStart(value, width);
  if (mode === "end") return `${takeDisplayStart(value, width - ellipsisWidth)}${ellipsis}`;

  const segmented = shortenPath(value, width, ellipsis);
  if (segmented !== undefined) return segmented;
  const head = Math.ceil((width - ellipsisWidth) / 2);
  return `${takeDisplayStart(value, head)}${ellipsis}${takeDisplayEnd(value, width - ellipsisWidth - head)}`;
};
