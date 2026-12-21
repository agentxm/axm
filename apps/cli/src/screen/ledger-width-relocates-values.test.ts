import * as textFormat from "./paint-text.js";
import { describe, expect, it } from "vitest";

import { plain, type Lines, type LedgerColumn, type LedgerRow, type Text } from "./doc.js";
import { paintText, type PaintWidth } from "./paint-text.js";

/** Every width a supported terminal takes, and the stream that has none. */
const WIDTHS: ReadonlyArray<PaintWidth> = [40, 60, 80, 100, 120, 200, "unbounded"];

const COLUMNS: ReadonlyArray<LedgerColumn> = [
  { header: "Extension", role: "name" },
  { header: "Version", role: "fixed", priority: "preferred" },
  { header: "Status", role: "fixed", priority: "required" },
  { header: "Detail", role: "elastic", priority: "optional" },
];

const ROWS: ReadonlyArray<LedgerRow> = [
  {
    mark: "update",
    cells: [
      "@acme/skills/incident-review",
      "2.0.0",
      "updated",
      "from 1.9.4, 42 files, /home/dev/work/platform-services/agent_extensions/incident-review",
    ],
  },
  {
    mark: "failed",
    cells: [
      "@acme-enterprise/knowledge/effect-v4",
      "0.4.2",
      "failed",
      "from 0.4.2, /home/dev/work/platform-services/agent_extensions/effect-v4",
    ],
    reason: "The archive does not match the integrity the lockfile records.",
  },
];

const ledger: Lines = [textFormat.ledger({ columns: COLUMNS, rows: ROWS })];

/**
 * The painted document with its whitespace removed. Where a value landed is
 * the painter's business; that every character of it is there is this
 * specification's.
 */
const compact = (value: string): string => value.replaceAll(/\s+/gu, "");

const paintedAt = (doc: Lines, width: PaintWidth): string =>
  compact(paintText(doc, { width, colors: false }).join("\n"));

/** Every cell a row carries except the protected name column's. */
const relocatableCells = (row: LedgerRow): ReadonlyArray<Text> =>
  row.cells.flatMap((cell, index) => (index === 0 || plain(cell).length === 0 ? [] : [cell]));

describe("Width relocates a ledger value", () => {
  it("keeps every value of every column at every width", () => {
    for (const width of WIDTHS) {
      const painted = paintedAt(ledger, width);
      for (const row of ROWS) {
        for (const cell of relocatableCells(row)) {
          expect(painted, `${String(width)}: ${plain(cell)}`).toContain(compact(plain(cell)));
        }
        if (row.reason !== undefined) {
          expect(painted, `${String(width)}: reason`).toContain(compact(plain(row.reason)));
        }
      }
    }
  });

  it("loses nothing at a narrower width that a wider one showed", () => {
    const widest = paintedAt(ledger, "unbounded");
    const values = ROWS.flatMap((row) => relocatableCells(row).map((cell) => compact(plain(cell))));
    for (const value of values) expect(widest).toContain(value);
    for (const width of WIDTHS) {
      const painted = paintedAt(ledger, width);
      for (const value of values) expect(painted, String(width)).toContain(value);
    }
  });

  it("shows a value a person copies whole, on a line of its own", () => {
    const command =
      "axm update @acme-enterprise/knowledge/effect-v4 --reinstall --ignore-release-age";
    const withCommand: Lines = [
      textFormat.ledger({
        columns: COLUMNS,
        rows: [
          {
            mark: "failed",
            cells: [
              "@acme-enterprise/knowledge/effect-v4",
              "0.4.2",
              "failed",
              [{ text: command, copyable: true }],
            ],
          },
        ],
      }),
    ];
    for (const width of WIDTHS) {
      const lines = paintText(withCommand, { width, colors: false });
      expect(
        lines.some((line) => line.includes(command)),
        `${String(width)} cut a copyable value`,
      ).toBe(true);
    }
  });
});
