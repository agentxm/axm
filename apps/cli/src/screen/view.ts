import * as textFormat from "./paint-text.js";
import type { FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

import {
  plain,
  type FormatLine,
  type Lines,
  type Status,
  type TableRow,
  type TableColumnPriority,
  type Text,
} from "./doc.js";
import { suggestionsDoc } from "./docs.js";
import { emptyDoc, type EmptyResult } from "./templates.js";

export interface ViewColumn<T> {
  readonly header: Text;
  readonly value: (row: T) => Text;
  readonly align?: "left" | "right";
  readonly width?: number;
  readonly minWidth?: number;
  readonly priority?: TableColumnPriority;
  /** The column that identifies each row; see `TableColumn.role`. */
  readonly role?: "name";
  /**
   * What an inventory's summary says instead of this column when every row
   * holds the same value, given one of those rows; `undefined` says nothing.
   * A column that repeats one value tells a reader nothing row by row, so it
   * is stated once.
   */
  readonly whenUniform?: (row: T) => Text | undefined;
}

export interface ViewField<T> {
  readonly label: Text;
  readonly value: (row: T) => Text;
}

/** The status mark of a row that needs attention, or `undefined` for one that does not. */
type ViewRowMark<T> = (row: T) => Status | undefined;

interface TableView<T> {
  readonly mark?: ViewRowMark<T>;
  readonly groupHeading?: (row: T) => Text | undefined;
  readonly hiddenHint?: string;
}

export const tableDoc = <T>(
  rows: ReadonlyArray<T>,
  columns: ReadonlyArray<ViewColumn<T>>,
  options: TableView<T> & { readonly caption?: Text } = {},
): Lines => {
  if (rows.length === 0) return [];
  const { caption, hiddenHint } = options;
  const renderRow = (row: T): TableRow => {
    const heading = options.groupHeading?.(row);
    const mark = options.mark?.(row);
    return {
      cells: columns.map((column) => column.value(row)),
      ...(heading === undefined ? {} : { heading }),
      ...(mark === undefined ? {} : { mark }),
    };
  };
  return [
    textFormat.table({
      columns: columns.map(({ value: _value, whenUniform: _uniform, ...column }) => column),
      rows: rows.map(renderRow),
      ...(caption === undefined ? {} : { caption }),
      ...(hiddenHint === undefined ? {} : { hiddenHint }),
    }),
  ];
};

export const fieldsDoc = <T>(row: T, fields: ReadonlyArray<ViewField<T>>): Lines => [
  textFormat.fields({
    fields: fields.map((field) => ({ label: field.label, value: field.value(row) })),
  }),
];

const summaryDoc = (summary: ReadonlyArray<Text>): Lines =>
  summary.length === 0 ? [] : [textFormat.summary({ parts: summary.map((text) => ({ text })) })];

/** A column with a stated uniform form whose rows, two or more, all hold one value. */
const isUniform = <T>(column: ViewColumn<T>, rows: ReadonlyArray<T>): boolean => {
  const [first, ...rest] = rows;
  if (column.whenUniform === undefined || first === undefined || rest.length === 0) return false;
  const value = plain(column.value(first));
  return rest.every((row) => plain(column.value(row)) === value);
};

/**
 * An inventory leads with any limits on what AXM could observe. A grouped
 * table opens with its summary, a flat table closes with it. When there is
 * nothing to list, the empty state says what is true and may name the
 * one next step. A column whose rows all hold one value leaves the table and
 * its stated form joins the summary, after `summary` and before `summaryTail`.
 */
export const inventoryDoc = <T>(
  options: TableView<T> & {
    readonly rows: ReadonlyArray<T>;
    readonly columns: ReadonlyArray<ViewColumn<T>>;
    /** Facts about the rows, which the painter joins with its separator. */
    readonly summary?: ReadonlyArray<Text>;
    /** Facts after the uniform columns' facts, such as what needs attention. */
    readonly summaryTail?: ReadonlyArray<Text>;
    /** Conditions about the inventory, such as observations it could not make. */
    readonly conditions?: ReadonlyArray<FormatLine>;
    readonly next?: ReadonlyArray<FailureSuggestedAction>;
    readonly empty: EmptyResult;
  },
): Lines => {
  const [first] = options.rows;
  const conditions = options.conditions ?? [];
  // No observed rows after a failed read is insufficient evidence of an empty workspace.
  if (first === undefined) return conditions.length > 0 ? conditions : emptyDoc(options.empty);
  const uniform = options.columns.filter((column) => isUniform(column, options.rows));
  const facts = uniform.flatMap((column) => {
    const fact = column.whenUniform?.(first);
    return fact === undefined ? [] : [fact];
  });
  const table = tableDoc(
    options.rows,
    options.columns.filter((column) => !uniform.includes(column)),
    options,
  );
  const summary = options.summary ?? [];
  const tail = options.summaryTail ?? [];
  return [
    ...conditions,
    ...(options.groupHeading
      ? [
          textFormat.summary({ parts: summary.map((text) => ({ text })), separator: "dot" }),
          ...facts.map((text) => textFormat.paragraph({ text, tone: "dim" })),
          ...summaryDoc(tail),
          ...table,
        ]
      : [...table, ...summaryDoc([...summary, ...facts, ...tail])]),
    ...suggestionsDoc(options.next),
  ];
};
