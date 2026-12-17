import type { ResolvedStyle } from "./paint-kit.js";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";

export type Tone = "neutral" | "ok" | "warn" | "error" | "info" | "dim";

/** A tone that carries a status glyph; `neutral` and `dim` carry none. */
export type Status = Exclude<Tone, "neutral" | "dim">;

/**
 * What happened to a unit. The first four are the operation's planned
 * changes; the rest are a unit that did not change as planned: `blocked` by
 * its own condition, `failed`, `rolled-back` after it ran, or `not-tried`
 * because the operation stopped before it.
 */
export type Change =
  "create" | "update" | "remove" | "unchanged" | "blocked" | "failed" | "rolled-back" | "not-tried";

type LiveMark = "working" | "waiting";

/** Every mark a gutter paints: an outcome, a change operation, or live progress. */
export type Mark = Change | Status | LiveMark;

/**
 * A category colour, one of the terminal's standard colours, that tells
 * like things apart without saying anything about how they went — such as an
 * extension's type in an inventory. A span's `tone` wins over its tint.
 */
export type Tint = "green" | "yellow" | "blue" | "magenta" | "cyan";

/**
 * What a span's text is, so every command shows the same kind of value the
 * same way: a `command` a person runs is tinted and never broken, a `url` is
 * never broken and becomes a terminal hyperlink where colour is on, an
 * `identifier` such as a one-time code or request ID is never broken, and a
 * `path` wraps at its separators. The formatter derives the styling; a view
 * names only the kind.
 */
type SpanKind = "command" | "url" | "identifier" | "path";

export interface Span {
  readonly text: string;
  readonly kind?: SpanKind;
  readonly tone?: Tone;
  readonly tint?: Tint;
  readonly bold?: boolean;
  readonly link?: string;
  /**
   * A value a person copies out of the terminal — a URL, a command, a one-time
   * code, a request identifier. The formatter never wraps, splits, or truncates
   * one: it moves to a line of its own and overflows the width instead.
   */
  readonly copyable?: true;
}

export type Text = string | ReadonlyArray<Span>;

export interface PaintSpan extends Span {
  /**
   * The formatter's own separator between two facts. Wrapping keeps it on the
   * line of the fact before it, so a wrapped aside never opens with one.
   */
  readonly separator?: true;
}

export type PaintText = string | ReadonlyArray<PaintSpan>;

export interface HeadlineOptions {
  readonly tone: Tone;
  readonly text: Text;
  /** Facts joined by the active glyph set's separator at the value column. */
  readonly aside?: ReadonlyArray<SummaryPart>;
  /** A settled verdict following a ledger; its rows already carry the outcome marks. */
  readonly verdict?: true;
}

export interface ParagraphOptions {
  readonly text: Text;
  readonly tone?: Tone;
  /** Align supporting lines with an interactive headline. A block always gets indentation and space around it. */
  readonly inset?: "line" | "block";
}

/**
 * How a ledger column takes and yields width: the `name` column is protected
 * and stacks above its values, a `fixed` column keeps its natural width, and an
 * `elastic` column takes the spare width and shrinks first.
 */
type LedgerColumnRole = "name" | "fixed" | "elastic";

export interface LedgerColumn {
  readonly header: Text;
  readonly role: LedgerColumnRole;
  readonly priority?: TableColumnPriority;
  readonly align?: "left" | "right";
}

export interface LedgerRow {
  readonly mark: Mark;
  readonly cells: ReadonlyArray<Text>;
  /** Nesting under the row above, such as a pack's members under their pack. */
  readonly depth?: number;
  /**
   * Why the row did not settle as planned. A reason has nowhere else to go, so
   * it is painted beneath its row at every width and every verbosity, before
   * anything the row carries for a reader who asked for more.
   */
  readonly reason?: Text;
  /** Per-agent outcomes and details, shown at verbose level. */
  readonly children?: Lines;
}

/** The rows a ledger folds into one line because they repeat one outcome. */
export interface LedgerFold {
  readonly mark: Mark;
  readonly count: number;
  readonly noun: string;
  readonly hint?: Text;
}

export interface LedgerOptions {
  readonly columns: ReadonlyArray<LedgerColumn>;
  readonly rows: ReadonlyArray<LedgerRow>;
  /** One line per group of rows that repeat an outcome, beneath the rows. */
  readonly folds?: ReadonlyArray<LedgerFold>;
}

export interface CalloutOptions {
  readonly tone: Tone;
  readonly title: Text;
  /**
   * Dim facts at the value column, such as a stable code and an exit code,
   * which the formatter joins with the active glyph set's separator.
   */
  readonly aside?: ReadonlyArray<SummaryPart>;
  readonly children?: Lines;
}

/**
 * How a column yields when the table is wider than the terminal: `required`
 * columns are never dropped, `optional` columns are dropped first, and
 * `preferred` columns (the default) are dropped only after every optional one.
 */
export type TableColumnPriority = "required" | "preferred" | "optional";

export interface TableColumn {
  readonly header: Text;
  /** The full name leads a stacked row when the grid runs out of space. */
  readonly role?: "name";
  readonly align?: "left" | "right";
  /** Preferred width in cells; the formatter shrinks below it under pressure. */
  readonly width?: number;
  /** Width the column keeps while it is shown; defaults to its header width. */
  readonly minWidth?: number;
  readonly priority?: TableColumnPriority;
}

export interface TableRow {
  /** The first row of a group introduces it without restarting column layout. */
  readonly heading?: Text;
  readonly cells: ReadonlyArray<Text>;
  /**
   * The status of a row that needs attention, painted in the gutter before
   * its first cell, so a reader scanning an inventory finds it without reading
   * every cell.
   */
  readonly mark?: Status;
}

/**
 * A read-only inventory. Its header and rows sit behind the gutter, so its
 * first column starts at the content column like every marked node.
 */
export interface TableOptions {
  /** How to recover optional fields that did not fit this table. */
  readonly hiddenHint?: string;
  readonly columns: ReadonlyArray<TableColumn>;
  readonly rows: ReadonlyArray<TableRow>;
  /** A title above the table, at the content column. */
  readonly caption?: Text;
}

export interface Field {
  readonly mark?: Mark | "deferred";
  readonly label: Text;
  readonly value: Text;
}

export interface FieldsOptions {
  readonly compact?: boolean;
  readonly fields: ReadonlyArray<Field>;
}

export interface NextOptions {
  readonly actions: ReadonlyArray<SuggestedAction>;
}

export interface SummaryPart {
  readonly text: Text;
}

export interface SummaryOptions {
  readonly separator?: "dot";
  readonly parts: ReadonlyArray<SummaryPart>;
}

/** A group of related nodes; the formatter sets sibling sections apart by a blank line. */
export interface SectionOptions {
  readonly title?: Text;
  readonly children: Lines;
}

/** Formatting waits for the destination's width. No terminal state is held by views. */
export type FormatLine = (style: ResolvedStyle, indent: number) => ReadonlyArray<string>;
export type Lines = ReadonlyArray<FormatLine>;

/** Whether the formatter must keep a span whole: copyable by flag or by kind. */
export const isCopyableSpan = (span: Span): boolean =>
  span.copyable === true ||
  span.kind === "command" ||
  span.kind === "url" ||
  span.kind === "identifier";

/** The link a span carries: its own, or a URL's text. */
export const spanLink = (span: Span): string | undefined =>
  span.link ?? (span.kind === "url" ? span.text : undefined);

/** The tint a span paints in: its own, or a command's. */
export const spanTint = (span: Span): Tint | undefined =>
  span.tint ?? (span.kind === "command" ? "cyan" : undefined);

export const plain = (value: Text): string =>
  typeof value === "string" ? value : value.map((span) => span.text).join("");
