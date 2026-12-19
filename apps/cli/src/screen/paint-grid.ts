import { plain } from "./doc.js";
import type {
  Lines,
  LedgerColumn,
  LedgerFold,
  LedgerOptions,
  LedgerRow,
  Mark,
  TableColumn,
  TableRow,
  TableOptions,
  PaintText,
  Tone,
} from "./doc.js";
import {
  COLUMN_GAP,
  GUTTER_WIDTH,
  MIN_FIELD_VALUE_WIDTH,
  blankGutter,
  gutter,
  markGlyph,
  paintLines,
  paintPrefixed,
  paintValue,
  proseStyle,
  remaining,
  spaceEntries,
  spaces,
  withSupplement,
  type ResolvedStyle,
  type PaintWidth,
} from "./paint-kit.js";
import { joinGridLine, layoutTable, type LayoutColumn, type TableLayout } from "./table-layout.js";
import type { Glyphs } from "./glyphs.js";
import { displayWidth, padDisplay } from "./width.js";
import { longestWordWidth, spansOf } from "./wrap-text.js";

/**
 * Label–value pairs with each value starting at `valueStart`. A label that
 * leaves less than `gap` cells before it, or a value whose longest word cannot
 * fit beside it or that would get less than a short line, moves the value
 * below the label instead of splitting it. Unbounded output never moves a
 * value: a long label pushes its own value right instead.
 */
export const paintFields = (
  fields: ReadonlyArray<{ readonly label: PaintText; readonly value: PaintText }>,
  style: ResolvedStyle,
  options: { readonly indent: number; readonly valueStart: number; readonly gap: number },
): ReadonlyArray<string> => {
  const { indent, gap } = options;
  const valueWidth = remaining(style.width, options.valueStart);
  return fields.flatMap((field) => {
    // A label with nothing beside it is painted alone, not padded to a value.
    if (plain(field.value).length === 0) {
      return paintPrefixed(field.label, style, { indent, first: "", tone: "dim" });
    }
    const labelWidth = displayWidth(plain(field.label));
    const valueStart = Math.max(options.valueStart, indent + labelWidth + gap);
    return valueWidth !== "unbounded" &&
      (valueStart > options.valueStart ||
        valueWidth < MIN_FIELD_VALUE_WIDTH ||
        longestWordWidth(field.value) > valueWidth)
      ? [
          ...paintPrefixed(field.label, style, { indent, first: "", tone: "dim" }),
          ...paintPrefixed(field.value, style, { indent: indent + 2, first: "" }),
        ]
      : paintPrefixed(field.value, style, {
          indent,
          first: padDisplay(paintValue(field.label, style, "dim"), valueStart - indent),
          rest: spaces(valueStart - indent),
        });
  });
};

// ---------------------------------------------------------------------------
// Tables and ledgers
// ---------------------------------------------------------------------------

interface GridSource {
  readonly columns: ReadonlyArray<LayoutColumn>;
  readonly headers: ReadonlyArray<PaintText>;
  readonly rows: ReadonlyArray<ReadonlyArray<PaintText>>;
}

const layoutColumn = (
  column: TableColumn | undefined,
  header: PaintText,
  cells: ReadonlyArray<PaintText>,
): LayoutColumn => {
  const values = [header, ...cells];
  return {
    headerWidth: displayWidth(plain(header)),
    naturalWidth: Math.max(0, ...values.map((value) => displayWidth(plain(value)))),
    wordWidth: Math.max(0, ...values.map(longestWordWidth)),
    ...(column?.width === undefined ? {} : { width: column.width }),
    ...(column?.minWidth === undefined ? {} : { minWidth: column.minWidth }),
    priority: column?.priority ?? "preferred",
    align: column?.align ?? "left",
  };
};

const cellAt = (row: ReadonlyArray<PaintText>, index: number): PaintText => row[index] ?? "";

/** Stack before cutting an owner, extension name or finding in half. */
const nameColumn = (laid: LayoutColumn): LayoutColumn => ({
  ...laid,
  minWidth: laid.naturalWidth,
  priority: "required",
});

const stackedName = (name: PaintText): PaintText =>
  /^@[^\s]+\//u.test(plain(name))
    ? spansOf(name).map((span) => ({ ...span, kind: "identifier" }))
    : name;

interface PaintedCell {
  readonly text: PaintText;
  readonly width: PaintWidth;
  readonly align: "left" | "right";
  /** Cells the content is indented by inside the column, on every line. */
  readonly lead?: number;
  /** The tree connector that fills the end of the lead, first line then the rest. */
  readonly branch?: { readonly first: string; readonly rest: string };
}

/** Paint one row of cells (possibly several lines) behind a first-line prefix. */
const paintCells = (
  cells: ReadonlyArray<PaintedCell>,
  style: ResolvedStyle,
  options: { readonly indent: number; readonly first: string; readonly tone?: Tone },
): ReadonlyArray<string> => {
  const painted = cells.map((cell) => {
    const lead = cell.lead ?? 0;
    const lines = paintLines(cell.text, remaining(cell.width, lead), style, options.tone);
    if (lead === 0) return lines;
    const branch = cell.branch;
    if (branch === undefined) return lines.map((line) => `${spaces(lead)}${line}`);
    const space = spaces(lead - displayWidth(branch.first));
    return lines.map(
      (line, index) =>
        `${space}${paintValue(index === 0 ? branch.first : branch.rest, style, "dim")}${line}`,
    );
  });
  const height = Math.max(1, ...painted.map((lines) => lines.length));
  const rest = spaces(displayWidth(options.first));
  return Array.from({ length: height }, (_, lineIndex) => {
    const line = joinGridLine(
      cells.map((cell, position) => ({
        text: painted[position]?.[lineIndex] ?? "",
        width: cell.width === "unbounded" ? 0 : cell.width,
        align: cell.align,
      })),
      COLUMN_GAP,
      padDisplay,
    );
    return `${spaces(options.indent)}${lineIndex === 0 ? options.first : rest}${line}`;
  });
};

const gridCells = (
  layout: Extract<TableLayout, { _tag: "grid" }>,
  cells: ReadonlyArray<PaintText>,
): ReadonlyArray<PaintedCell> =>
  layout.columns.map((column) => ({
    text: cellAt(cells, column.index),
    width: column.width,
    align: column.align,
  }));

const hiddenColumnsNote = (
  source: GridSource,
  hidden: ReadonlyArray<number>,
  style: ResolvedStyle,
  indent: number,
): ReadonlyArray<string> => {
  if (hidden.length === 0) return [];
  const names = hidden.map((index) => plain(source.headers[index] ?? "")).join(", ");
  // Set apart from the rows so it never reads as one of them, and saying how
  // to see what it left out.
  return [
    "",
    ...paintPrefixed(`${names}${style.glyphs.keySeparator}Show with --verbose`, style, {
      indent,
      first: "",
      tone: "dim",
    }),
  ];
};

/**
 * A table sits behind the gutter: its header and unmarked rows leave the
 * gutter blank, and a row that needs attention puts its status mark there.
 * Stacked rows carry their mark on their first field.
 */
export const paintTable = (
  { columns, rows }: TableOptions,
  style: ResolvedStyle,
  indent: number,
): ReadonlyArray<string> => {
  const heading = (row: TableRow): ReadonlyArray<string> =>
    row.heading === undefined
      ? []
      : ["", ...paintPrefixed(row.heading, style, { indent, first: "" })];
  const headers = columns.map((column) => column.header);
  const rowGutter = (row: TableRow): string =>
    row.mark === undefined ? blankGutter : gutter(markGlyph(row.mark, style));
  const source: GridSource = {
    headers,
    rows: rows.map((row) => row.cells),
    columns: columns.map((column, index) => {
      const laid = layoutColumn(
        column,
        column.header,
        rows.map((row) => cellAt(row.cells, index)),
      );
      if (column.role === "name") return nameColumn(laid);
      return style.verbose ? { ...laid, priority: "required" } : laid;
    }),
  };
  const layout = layoutTable({
    columns: source.columns,
    available: remaining(style.width, indent + GUTTER_WIDTH),
    gap: COLUMN_GAP,
    stackBelow: style.width === "unbounded" ? 0 : Math.max(0, 40 - indent - GUTTER_WIDTH),
    optionalWhole: true,
  });
  if (layout._tag === "stacked") {
    const fieldsStart = indent + GUTTER_WIDTH;
    const nameIndex = columns.findIndex((column) => column.role === "name");
    const hidden = source.columns.flatMap((column, index) =>
      column.priority === "optional" ? [index] : [],
    );
    const stacked = rows.flatMap((row, rowIndex) => {
      const name = cellAt(row.cells, nameIndex);
      const fields = columns.flatMap((column, index) => {
        const value = cellAt(row.cells, index);
        return index === nameIndex || hidden.includes(index) || plain(value).length === 0
          ? []
          : [{ label: column.header, value }];
      });
      const [first, ...rest] = [
        ...(plain(name).length === 0
          ? []
          : paintPrefixed(stackedName(name), style, { indent: fieldsStart, first: "" })),
        ...paintFields(fields, style, {
          indent: fieldsStart,
          valueStart:
            fieldsStart +
            Math.max(0, ...fields.map((field) => displayWidth(plain(field.label)))) +
            2,
          gap: 2,
        }),
      ];
      if (first === undefined) return [];
      return [
        ...(rowIndex === 0 ? [] : [""]),
        ...heading(row),
        spaces(indent) + rowGutter(row) + first.slice(fieldsStart),
        ...rest,
      ];
    });
    return [...stacked, ...hiddenColumnsNote(source, hidden, style, fieldsStart)];
  }
  const painted = rows.map((row) => ({
    row,
    lines: paintCells(gridCells(layout, row.cells), style, { indent, first: rowGutter(row) }),
  }));
  // Once a row wraps, set all rows apart so continuations stay unambiguous.
  const wraps = painted.some(({ lines }) => lines.length > 1);
  const header = paintCells(gridCells(layout, headers), style, {
    indent,
    first: blankGutter,
    tone: "dim",
  });
  return [
    ...painted.flatMap(({ row, lines }, index) => [
      ...(index > 0 && wraps ? [""] : []),
      ...heading(row),
      ...(index === 0 ? header : []),
      ...lines,
    ]),
    ...hiddenColumnsNote(source, layout.hidden, style, indent + GUTTER_WIDTH),
  ];
};

// ---------------------------------------------------------------------------
// Ledgers
// ---------------------------------------------------------------------------

/** How deep a nested row's name is indented inside the name column. */
const DEPTH_INDENT = 2;

/** Cells a nested row's name is indented by, inside the name column. */
const depthLead = (row: LedgerRow): number => Math.max(0, row.depth ?? 0) * DEPTH_INDENT;

/**
 * The connector a nested row's name hangs from: a branch, or the last branch
 * where no later row shares its parent. A row whose own rows follow it keeps
 * the trunk beside its wrapped lines.
 */
const treeBranch = (
  rows: ReadonlyArray<LedgerRow>,
  index: number,
  glyphs: Glyphs,
): PaintedCell["branch"] => {
  const depth = rows[index]?.depth ?? 0;
  if (depth === 0) return undefined;
  const later = rows.slice(index + 1);
  const end = later.findIndex((row) => (row.depth ?? 0) < depth);
  const last = !(end === -1 ? later : later.slice(0, end)).some(
    (row) => (row.depth ?? 0) === depth,
  );
  return last
    ? { first: glyphs.tree.last, rest: spaces(DEPTH_INDENT) }
    : { first: glyphs.tree.branch, rest: glyphs.tree.trunk };
};

/**
 * A ledger column as the layout engine sees it. The `name` column is required
 * and keeps the key lane, so the second column starts at the value column; a
 * `fixed` column keeps its natural width; an `elastic` column shrinks first
 * and takes the spare width.
 */
const ledgerColumn = (
  column: LedgerColumn,
  cells: ReadonlyArray<PaintText>,
  nameLaneWidth: number,
): LayoutColumn => {
  const laid = layoutColumn(
    {
      header: column.header,
      priority: column.role === "name" ? "required" : (column.priority ?? "preferred"),
      ...(column.align === undefined ? {} : { align: column.align }),
    },
    column.header,
    cells,
  );
  if (column.role === "name") {
    // Give back unused padding before moving the values below the name.
    return { ...nameColumn(laid), naturalWidth: Math.max(laid.naturalWidth, nameLaneWidth) };
  }
  return column.role === "fixed" ? { ...laid, minWidth: laid.naturalWidth } : laid;
};

/**
 * The tone a reason takes: its own row's mark, so the line and the mark above
 * it make one claim. A row that simply never ran states a fact rather than a
 * failure, and a row undone because of another row's failure states a
 * consequence of that cause, so both read as asides and leave the colour to
 * the cause.
 */
const reasonTone = (mark: Mark): Tone => {
  switch (mark) {
    case "failed":
    case "error":
      return "error";
    case "blocked":
    case "warn":
      return "warn";
    default:
      return "dim";
  }
};

/**
 * The cells of the columns the grid could not lay out, beneath the row they
 * belong to. A value that does not fit beside its row moves under it; it never
 * leaves the document. One hidden column needs no label — the value is the
 * only thing missing — and several are named so a reader knows which is which.
 */
const relocatedText = (
  row: LedgerRow,
  hidden: ReadonlyArray<number>,
  headers: ReadonlyArray<PaintText>,
  glyphs: Glyphs,
): PaintText => {
  const shown = hidden.flatMap((index) => {
    const cell = cellAt(row.cells, index);
    return plain(cell).length === 0 ? [] : [{ header: plain(headers[index] ?? ""), cell }];
  });
  const [only] = shown;
  if (only === undefined) return "";
  if (shown.length === 1) return only.cell;
  return shown.flatMap((part, position) => [
    ...(position === 0 ? [] : [{ text: glyphs.separator, separator: true as const }]),
    ...(part.header.length === 0 ? [] : [{ text: `${part.header}  ` }]),
    ...spansOf(part.cell),
  ]);
};

const paintRelocated = (
  row: LedgerRow,
  hidden: ReadonlyArray<number>,
  headers: ReadonlyArray<PaintText>,
  style: ResolvedStyle,
  indent: number,
): ReadonlyArray<string> => {
  const text = relocatedText(row, hidden, headers, style.glyphs);
  // A nested row's values sit beneath its indented name, not its parent's.
  return plain(text).length === 0
    ? []
    : paintPrefixed(text, style, {
        indent: indent + GUTTER_WIDTH + depthLead(row),
        first: "",
        tone: "dim",
      });
};

/**
 * Why a row did not settle as planned, at the content column beneath it. It is
 * painted whatever the layout did to the columns, because the reason is the
 * one value a reader cannot recover from anywhere else.
 */
const paintReason = (
  row: LedgerRow,
  style: ResolvedStyle,
  indent: number,
): ReadonlyArray<string> =>
  row.reason === undefined || plain(row.reason).length === 0
    ? []
    : paintPrefixed(row.reason, proseStyle(style), {
        indent: indent + GUTTER_WIDTH + depthLead(row),
        first: "",
        tone: reasonTone(row.mark),
      });

/** The fold line: a mark, how many rows it stands for, and how to reveal them. */
const paintFold = (
  fold: LedgerFold,
  style: ResolvedStyle,
  indent: number,
): ReadonlyArray<string> => {
  const lines = paintPrefixed(`${String(fold.count)} ${fold.noun}`, style, {
    indent,
    first: gutter(markGlyph(fold.mark, style)),
  });
  return fold.hint === undefined
    ? lines
    : withSupplement(lines, fold.hint, style, indent + GUTTER_WIDTH);
};

/**
 * One ledger: a dim header line, one gutter-marked line per row, and a fold
 * line for each group of rows that repeat an outcome. Columns after the name
 * start at the value column, so a ledger, its fields, and its answers share
 * one lane.
 *
 * Under width pressure a ledger wraps its cells, then drops its `optional`
 * columns, then stacks each row into its mark and name with its remaining
 * values dim beneath. A value a dropped column held is repainted under its own
 * row, and a row's reason is painted there whatever the layout chose, so width
 * moves what a ledger carries and never removes it.
 */
export const paintLedger = (
  node: LedgerOptions,
  style: ResolvedStyle,
  indent: number,
  paintChildren: (doc: Lines, style: ResolvedStyle, indent: number) => ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const glyphs = style.glyphs;
  const nameLaneWidth = Math.max(1, style.valueColumn - indent - GUTTER_WIDTH - COLUMN_GAP);
  const columns = node.columns.map((column, index) =>
    ledgerColumn(
      column,
      node.rows.map((row) => {
        const cell = cellAt(row.cells, index);
        // A nested name is measured with its indent, so the column holds both.
        return index === 0 && depthLead(row) > 0 ? `${spaces(depthLead(row))}${plain(cell)}` : cell;
      }),
      nameLaneWidth,
    ),
  );
  const layout = layoutTable({
    columns,
    available: remaining(style.width, indent + GUTTER_WIDTH),
    gap: COLUMN_GAP,
    stackBelow: 0,
    droppable: ["optional"],
    wrapBeforeDrop: true,
  });
  const fold = (node.folds ?? []).flatMap((each) => paintFold(each, style, indent));
  // Keep each tree connected. Only separate independent rows where a reader
  // needs to distinguish a continuation from the next entry.
  const body = (cells: (row: LedgerRow, index: number) => ReadonlyArray<string>) => {
    const rows = node.rows.map((row, index) => [
      ...cells(row, index),
      ...paintReason(row, style, indent),
      ...(row.children === undefined
        ? []
        : paintChildren(row.children, style, indent + GUTTER_WIDTH)),
    ]);
    return [
      ...spaceEntries(rows, (index) => (node.rows[index]?.depth ?? 0) > 0),
      ...(rows.length > 0 && fold.length > 0 ? [""] : []),
      ...fold,
    ];
  };
  if (layout._tag !== "grid") {
    // Stacked: the mark and the name on one line, the rest dim beneath it.
    return body((row, index) => {
      const branch = treeBranch(node.rows, index, glyphs);
      // A stacked row keeps every value it has, optional columns included:
      // there is no narrower layout left for one of them to move to.
      const rest = node.columns
        .flatMap((_column, position) => (position === 0 ? [] : [cellAt(row.cells, position)]))
        .filter((cell) => plain(cell).length > 0);
      return [
        // The mark stays in the gutter; only the name moves under its parent.
        ...paintPrefixed(stackedName(cellAt(row.cells, 0)), style, {
          indent,
          first: `${gutter(markGlyph(row.mark, style))}${
            branch === undefined
              ? spaces(depthLead(row))
              : `${spaces(depthLead(row) - displayWidth(branch.first))}${paintValue(branch.first, style, "dim")}`
          }`,
        }),
        ...(rest.length === 0
          ? []
          : paintPrefixed(
              rest.flatMap((cell, position) => [
                ...(position === 0 ? [] : [{ text: glyphs.separator, separator: true as const }]),
                ...(typeof cell === "string" ? [{ text: cell }] : cell),
              ]),
              style,
              { indent: indent + GUTTER_WIDTH + depthLead(row), first: "", tone: "dim" },
            )),
      ];
    });
  }
  const headers = node.columns.map((column) => column.header);
  const headerCells = gridCells(layout, headers);
  const rowCells = (row: LedgerRow, index: number): ReadonlyArray<PaintedCell> => {
    const cells = gridCells(layout, row.cells);
    const lead = depthLead(row);
    const [name, ...rest] = cells;
    if (lead === 0 || name === undefined) return cells;
    const branch = treeBranch(node.rows, index, glyphs);
    return [{ ...name, lead, ...(branch === undefined ? {} : { branch }) }, ...rest];
  };
  return [
    ...(headerCells.some((header) => plain(header.text).length > 0)
      ? paintCells(headerCells, style, {
          indent,
          first: blankGutter,
          tone: "dim",
        })
      : []),
    ...body((row, index) => [
      ...paintCells(rowCells(row, index), style, {
        indent,
        first: gutter(markGlyph(row.mark, style)),
      }),
      ...paintRelocated(row, layout.hidden, headers, style, indent),
    ]),
  ];
};
