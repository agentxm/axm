import { isCopyableSpan, plain, spanLink } from "./doc.js";
import type { Mark, PaintSpan, PaintText, Tone } from "./doc.js";
import { asciiGlyphs, unicodeGlyphs, type Glyphs } from "./glyphs.js";
import { decorations, families, tones, type Palette } from "./identity.js";
import { displayWidth } from "./width.js";
import { wrapText } from "./wrap-text.js";

const ESC = "\u001b[";
export const RESET = `${ESC}0m`;

export const COLUMN_GAP = 3;
/**
 * Every marked row displays its mark in this gutter — a space, the mark, and
 * spaces to fill — so content after any mark starts at the same column.
 */
export const GUTTER_WIDTH = 5;
/**
 * Preferred width of the key lane between the gutter and the value column,
 * matching the preferred width of a ledger's name column.
 */
const KEY_WIDTH = 27;
export const MIN_FIELD_VALUE_WIDTH = 12;
/** `"unbounded"` paints natural widths: no wrapping, truncation, or padding to a terminal width. */
export type PaintWidth = number | "unbounded";

export interface PaintStyle {
  readonly interactive?: boolean;
  readonly verbose?: boolean;
  readonly width: PaintWidth;
  readonly colors: boolean;
  readonly emoji?: boolean;
  readonly palette?: Palette;
  readonly glyphs?: Glyphs;
}

export interface ResolvedStyle {
  readonly interactive: boolean;
  readonly verbose: boolean;
  readonly width: PaintWidth;
  readonly colors: boolean;
  readonly emoji: boolean;
  readonly palette: Palette;
  readonly glyphs: Glyphs;

  /**
   * Cells before the value column that fields and ledgers share
   * across one document; below twice its preferred column it moves left to
   * keep half the terminal width for values.
   */
  readonly valueColumn: number;
}

/** Limit reading distance on wide terminals. Pipes and grids keep their natural width. */
const PROSE_COLUMNS = 96;
export const proseStyle = (style: ResolvedStyle): ResolvedStyle =>
  style.width === "unbounded" || style.width <= PROSE_COLUMNS
    ? style
    : { ...style, width: PROSE_COLUMNS };

export const resolveStyle = (style: PaintStyle): ResolvedStyle => {
  const width = style.width === "unbounded" ? "unbounded" : Math.max(20, style.width);
  const preferred = GUTTER_WIDTH + KEY_WIDTH + COLUMN_GAP;
  const glyphs = style.glyphs ?? unicodeGlyphs;
  return {
    width,
    colors: style.colors,
    emoji: style.emoji === true && style.colors && glyphs !== asciiGlyphs && width !== "unbounded",
    palette: style.palette ?? "ansi",
    verbose: style.verbose === true,
    interactive: style.interactive ?? width !== "unbounded",
    glyphs,

    valueColumn:
      width === "unbounded"
        ? preferred
        : Math.max(GUTTER_WIDTH, Math.min(preferred, Math.floor(width / 2))),
  };
};

const spanInk = (span: PaintSpan, inherited?: Tone) => {
  if (span.tone !== undefined) return tones[span.tone];
  if (span.kind === "command" || span.kind === "url") return tones.command;
  if (inherited === "warn" || inherited === "error") return tones[inherited];
  if (span.extension !== undefined) return families[span.extension].ink;
  return tones[inherited ?? "neutral"];
};

const styleSpan = (span: PaintSpan, style: ResolvedStyle, inherited?: Tone): string => {
  if (!style.colors) return span.text;
  const prefix = `${span.bold === true ? `${ESC}1m` : ""}${spanInk(span, inherited)[style.palette]}`;
  const link = spanLink(span);
  const linked =
    link === undefined ? span.text : `\u001b]8;;${link}\u001b\\${span.text}\u001b]8;;\u001b\\`;
  return prefix.length === 0 ? linked : `${prefix}${linked}${RESET}`;
};

const paintSpans = (
  spans: ReadonlyArray<PaintSpan>,
  style: ResolvedStyle,
  inherited?: Tone,
): string => spans.map((span) => styleSpan(span, style, inherited)).join("");

/** Resolve optional marks once, before measuring. Never put them inside a link or copy target. */
const decorated = (
  value: PaintText,
  style: ResolvedStyle,
  width: PaintWidth,
  tone?: Tone,
): PaintText => {
  if (typeof value !== "string" && value.some((span) => span.arrow || span.status))
    value = value.map((span) => {
      if (span.status !== undefined) return { ...span, text: style.glyphs.outcomes[span.status] };
      return span.arrow && style.glyphs !== asciiGlyphs ? { ...span, text: " → " } : span;
    });
  if (
    !style.emoji ||
    typeof value === "string" ||
    tone === "warn" ||
    tone === "error" ||
    !value.some((span) => span.icon !== undefined)
  )
    return value;
  return value.flatMap((span) => {
    if (span.icon === undefined || span.tone === "warn" || span.tone === "error") return [span];
    const prefix = decorations[span.icon].icon + " ";
    const first = isCopyableSpan(span) ? span.text : span.text.split(/\s/u, 1)[0];
    if (!first || !fits(width, prefix + first)) return [span];
    // Keep the space inside the prefix so the mark travels with its first word.
    return [{ text: prefix, copyable: true }, span];
  });
};

export const paintValue = (value: PaintText, style: ResolvedStyle, inherited?: Tone): string => {
  const text = decorated(value, style, style.width, inherited);
  return paintSpans(typeof text === "string" ? [{ text }] : text, style, inherited);
};

/** Keep compact peers together, but make continuations unambiguous. */
export const spaceEntries = (
  entries: ReadonlyArray<ReadonlyArray<string>>,
  nested?: (index: number) => boolean,
): ReadonlyArray<string> =>
  entries.flatMap((entry, index) => {
    const previous = entries[index - 1];
    return previous && !nested?.(index) && (previous.length > 1 || entry.length > 1)
      ? ["", ...entry]
      : entry;
  });

/** Width left for content after `used` cells, never below one cell. */
export const remaining = (width: PaintWidth, used: number): PaintWidth =>
  width === "unbounded" ? "unbounded" : Math.max(1, width - used);

const fits = (width: PaintWidth, line: string): boolean =>
  width === "unbounded" || displayWidth(line) <= width;

/** Wrap and paint a value into lines without any indentation. */
export const paintLines = (
  value: PaintText,
  width: PaintWidth,
  style: ResolvedStyle,
  tone?: Tone,
): ReadonlyArray<string> =>
  wrapText(decorated(value, style, width, tone), width).map((line) =>
    paintSpans(line, style, tone),
  );

export const spaces = (count: number): string => " ".repeat(Math.max(0, count));

/**
 * Paint a value behind a first-line prefix, continuation lines behind `rest`
 * (defaulting to blank space as wide as `first`).
 */
export const paintPrefixed = (
  value: PaintText,
  style: ResolvedStyle,
  options: {
    readonly indent: number;
    readonly first: string;
    readonly rest?: string;
    readonly tone?: Tone;
  },
): ReadonlyArray<string> => {
  const rest = options.rest ?? spaces(displayWidth(options.first));
  const used = options.indent + Math.max(displayWidth(options.first), displayWidth(rest));
  const lines = paintLines(value, remaining(style.width, used), style, options.tone);
  const indent = spaces(options.indent);
  return (lines.length === 0 ? [""] : lines).map(
    (line, index) => `${indent}${index === 0 ? options.first : rest}${line}`,
  );
};

export const dim = (value: string, style: ResolvedStyle): string =>
  paintSpans([{ text: value, tone: "dim" }], style);

export const statusGlyph = (tone: Tone, glyphs: Glyphs): string | undefined =>
  tone === "neutral" || tone === "dim" ? undefined : glyphs.outcomes[tone];

/**
 * The glyph a ledger row's mark paints: a status glyph, a change operation,
 * or a working or waiting indicator while a unit is in flight.
 */
export const markGlyph = (mark: Mark, style: ResolvedStyle): string => {
  if (mark === "working") return "...";
  if (mark === "waiting") return ".";
  const glyph = style.glyphs.outcomes[mark];
  switch (mark) {
    case "failed":
    case "error":
      return paintValue(glyph, style, "error");
    case "blocked":
    case "warn":
      return paintValue(glyph, style, "warn");
    case "ok":
    case "info":
      return paintValue(glyph, style, mark);
    default:
      return glyph;
  }
};

/** A mark (or none) in the gutter, padded so content starts after it. */
export const gutter = (mark: string | undefined): string => {
  const cell = ` ${mark ?? ""}`;
  return `${cell}${spaces(GUTTER_WIDTH - displayWidth(cell))}`;
};

export const blankGutter = spaces(GUTTER_WIDTH);

export const bold = (value: PaintText): ReadonlyArray<PaintSpan> =>
  (typeof value === "string" ? [{ text: value }] : value).map((span) => ({ ...span, bold: true }));

export const joinedParts = (
  parts: ReadonlyArray<{ readonly text: PaintText }>,
  separator: string,
): ReadonlyArray<PaintSpan> =>
  parts.flatMap((part, index) => [
    ...(index === 0 ? [] : [{ text: separator, separator: true as const }]),
    ...(typeof part.text === "string" ? [{ text: part.text }] : part.text),
  ]);

/**
 * Append a dim aside to the last line when it fits, else paint it wrapped on
 * lines of its own at `ownLineIndent`.
 */
export const withSupplement = (
  lines: ReadonlyArray<string>,
  trailing: PaintText,
  style: ResolvedStyle,
  ownLineIndent: number,
  gap = "  ",
): ReadonlyArray<string> => {
  if (plain(trailing).length === 0) return lines;
  const painted = paintValue(trailing, style, "dim");
  if (painted.length === 0) return lines;
  const last = lines[lines.length - 1];
  const joined = last === undefined ? undefined : `${last}${gap}${painted}`;
  if (joined !== undefined && fits(style.width, joined)) return [...lines.slice(0, -1), joined];
  return [
    ...lines,
    ...paintPrefixed(trailing, style, {
      indent: ownLineIndent,
      first: "",
      tone: "dim",
    }),
  ];
};
