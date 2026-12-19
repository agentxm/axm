import {
  plain,
  type FormatLine,
  type Lines,
  type Span,
  type HeadlineOptions,
  type ParagraphOptions,
  type LedgerOptions,
  type LedgerColumn,
  type LedgerRow,
  type TableColumn,
  type TableRow,
  type CalloutOptions,
  type FieldsOptions,
  type TableOptions,
  type NextOptions,
  type SummaryOptions,
  type SectionOptions,
} from "./doc.js";
import { fragment } from "./grammar.js";
import { displayWidth, truncateLine } from "./width.js";
import { paintFields, paintLedger, paintTable } from "./paint-grid.js";
import {
  COLUMN_GAP,
  GUTTER_WIDTH,
  bold,
  dim,
  gutter,
  markGlyph,
  joinedParts,
  paintPrefixed,
  paintValue,
  proseStyle,
  resolveStyle,
  spaceEntries,
  spaces,
  statusGlyph,
  withSupplement,
  type PaintStyle,
  type ResolvedStyle,
} from "./paint-kit.js";
export type { PaintStyle, PaintWidth } from "./paint-kit.js";

// Resolve width, color and detail when printing. Compose ordinary text
// formatters directly, including the rows of nested operation reports.
const lines = (parts: Lines, style: ResolvedStyle, indent: number) =>
  parts.flatMap((format) => format(style, indent));

/** A nested table or field list belongs directly under its heading. */
const underHeading = (parts: Lines, style: ResolvedStyle, indent: number) => {
  const body = lines(parts, style, indent);
  const first = body.findIndex((line) => line !== "");
  return first < 0 ? [] : body.slice(first);
};

/** Grids already supply a gutter, so keep their original indent beneath a caption. */
export const captioned =
  (caption: FormatLine, body: Lines): FormatLine =>
  (style, indent) => ["", ...caption(style, indent), ...underHeading(body, style, indent)];

export const entries =
  (items: ReadonlyArray<Lines>): FormatLine =>
  (style, indent) =>
    spaceEntries(items.map((item) => lines(item, style, indent)));

export const paintText = (parts: Lines, style: PaintStyle): ReadonlyArray<string> => {
  const text = lines(parts, resolveStyle(style), 0);
  const compact = text.filter(
    (line, index) => line !== "" || (index > 0 && text[index - 1] !== ""),
  );
  if (compact.at(-1) === "") compact.pop();
  return compact;
};
export const blank: FormatLine = () => [""];
export const raw =
  ({ content }: { readonly content: string }): FormatLine =>
  (_, indent) =>
    content.split("\n").map((line) => (line.length > 0 ? spaces(indent) + line : ""));
export const paragraph =
  ({ text, inset, tone }: ParagraphOptions): FormatLine =>
  (style, indent) => {
    const words = paintPrefixed(text, proseStyle(style), {
      indent:
        inset === "block" || (inset === "line" && style.interactive)
          ? indent + GUTTER_WIDTH
          : indent,
      first: "",
      ...(tone === undefined ? {} : { tone }),
    });
    return inset === "block" ? ["", ...words, ""] : words;
  };

export const headline =
  ({ tone, text, verdict, aside }: HeadlineOptions): FormatLine =>
  (style, indent) => {
    const festive =
      style.emoji &&
      (tone === "ok" || tone === "info") &&
      typeof text !== "string" &&
      text[0]?.icon !== undefined;
    const mark = verdict === true || festive ? undefined : statusGlyph(tone, style.glyphs);
    const title = paintPrefixed(verdict === true ? bold(text) : text, style, {
      indent,
      first: mark === undefined ? "" : gutter(paintValue(mark, style, tone)),
      tone,
    });
    if (!aside?.length) return title;
    return [
      ...title,
      ...paintPrefixed(joinedParts(aside, style.glyphs.separator), proseStyle(style), {
        indent: indent + (mark === undefined ? 2 : GUTTER_WIDTH),
        first: "",
        tone: "dim",
      }),
    ];
  };

export const callout =
  ({ title, children, tone, aside }: CalloutOptions): FormatLine =>
  (style, indent) => [
    "",
    ...headline({ text: title, tone, ...(aside === undefined ? {} : { aside }) })(
      proseStyle(style),
      indent,
    ),
    ...underHeading(children ?? [], style, indent + GUTTER_WIDTH),
    "",
  ];

/** A column of absent values steals room from names and useful detail. */
const populatedGrid = <C extends LedgerColumn | TableColumn, R extends LedgerRow | TableRow>(data: {
  readonly columns: ReadonlyArray<C>;
  readonly rows: ReadonlyArray<R>;
}) => {
  const keep = data.columns.flatMap((column, index) =>
    column.role === "name" ||
    data.rows.some((row) => {
      const value = plain(row.cells[index] ?? "");
      return value !== "" && value !== "-";
    })
      ? [index]
      : [],
  );
  return keep.length === data.columns.length
    ? data
    : {
        ...data,
        columns: data.columns.filter((_, index) => keep.includes(index)),
        rows: data.rows.map((row) => ({
          ...row,
          cells: keep.map((index) => row.cells[index] ?? ""),
        })),
      };
};

export const ledger = (data: LedgerOptions): FormatLine => {
  const visible = { ...data, ...populatedGrid(data) };
  return (style, indent) => ["", ...paintLedger(visible, style, indent, lines), ""];
};
export const table = (options: TableOptions): FormatLine => {
  const visible = populatedGrid(options);
  return (style, indent) => [
    "",
    ...(options.caption === undefined
      ? []
      : paintPrefixed(options.caption, style, { indent, first: "" })),
    ...paintTable(visible, style, indent),
    "",
  ];
};
export const fields =
  ({ fields, compact }: FieldsOptions): FormatLine =>
  (style, indent) => {
    const start = Math.max(indent, GUTTER_WIDTH);
    const valueStart = compact
      ? Math.min(
          style.valueColumn,
          start +
            Math.max(0, ...fields.map(({ label }) => displayWidth(plain(label)))) +
            COLUMN_GAP,
        )
      : style.valueColumn;
    return [
      "",
      ...fields.flatMap((field) => {
        const lines = paintFields([field], style, { indent: start, valueStart, gap: COLUMN_GAP });
        const [first, ...rest] = lines;
        if (field.mark === undefined || first === undefined) return lines;
        const glyph =
          field.mark === "deferred" ? style.glyphs.deferred : markGlyph(field.mark, style);
        return [spaces(start - GUTTER_WIDTH) + gutter(glyph) + first.slice(start), ...rest];
      }),
      "",
    ];
  };
export const next =
  ({ actions }: NextOptions): FormatLine =>
  (style, indent) => [
    "",
    spaces(indent) + (style.interactive ? paintValue(bold("Next"), style) : dim("Next", style)),
    ...spaceEntries(
      actions.map((action) => {
        const prose = proseStyle(style);
        const description = fragment(action.description);
        const targetText = action.cmd ?? action.url ?? "";
        const start = indent + GUTTER_WIDTH;
        if (targetText.length === 0)
          return paintPrefixed(description, prose, { indent: start, first: "", tone: "dim" });
        const target: ReadonlyArray<Span> = [
          { text: targetText, kind: action.url === undefined ? "command" : "url" },
        ];
        const command = paintPrefixed(target, style, { indent: start, first: "" });
        return plain(description).length === 0
          ? command
          : withSupplement(command, description, prose, start + 2, spaces(COLUMN_GAP));
      }),
    ),
    "",
  ];
export const cancelledSelection =
  (message: string): FormatLine =>
  (style) => {
    const { cancelled, keySeparator } = style.glyphs;
    const suffix = `${keySeparator}Cancelled`;
    const full = `${cancelled}  ${message}${suffix}`;
    if (style.width === "unbounded" || displayWidth(full) <= style.width) return [dim(full, style)];
    const subject = message.replace(/^Select /u, "");
    const title = truncateLine(
      subject,
      style.width - displayWidth(cancelled + " " + suffix),
      "...",
    );
    return [dim(`${cancelled} ${title}${suffix}`, style)];
  };

export const multiSelectHelp =
  (arrows: string): FormatLine =>
  (style, indent) => {
    const keys = [`${arrows} Move`, "Space Toggle", "Enter Continue", "Esc Cancel"];
    const hints = keyHints(keys)(style, indent);
    return hints.length > 2 ? [dim(`${arrows} Space Enter Esc`, style)] : hints;
  };

export const keyHints =
  (keys: ReadonlyArray<string>): FormatLine =>
  (style, indent) => {
    const parts = joinedParts(
      keys.map((text) => ({ text: [{ text, copyable: true }] })),
      style.glyphs.keySeparator,
    );
    return paintPrefixed(parts, style, { indent, first: "", tone: "dim" });
  };

export const summary =
  ({ parts, separator }: SummaryOptions): FormatLine =>
  (style, indent) =>
    paintPrefixed(
      joinedParts(parts, separator === "dot" ? style.glyphs.keySeparator : style.glyphs.separator),
      proseStyle(style),
      { indent, first: "" },
    );
export const section =
  ({ title, children }: SectionOptions): FormatLine =>
  (style, indent) =>
    title === undefined
      ? lines(children, style, indent)
      : [
          "",
          ...paintPrefixed(title, style, { indent, first: "", tone: "dim" }),
          ...underHeading(children, style, indent + GUTTER_WIDTH),
        ];
