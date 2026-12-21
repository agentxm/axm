import { describe, expect, it } from "vitest";

import type { Lines } from "./doc.js";
import { paintText } from "./paint-text.js";
import { inventoryDoc, type ViewColumn } from "./view.js";

interface Row {
  readonly name: string;
  readonly agents: string;
}

const COLUMNS: ReadonlyArray<ViewColumn<Row>> = [
  { header: "Name", role: "name", priority: "required", value: (row) => row.name },
  {
    header: "Agents",
    value: (row) => row.agents,
    whenUniform: (row) => `configured for ${row.agents}`,
  },
];

const inventory = (rows: ReadonlyArray<Row>): Lines =>
  inventoryDoc({
    rows,
    columns: COLUMNS,
    summary: [`${String(rows.length)} skills`],
    summaryTail: ["1 needs attention"],
    empty: { statement: "No skills" },
  });

const lines = (doc: Lines) => paintText(doc, { width: "unbounded", colors: false });
const tableHeaders = (doc: Lines) =>
  lines(doc)
    .find((line) => line.includes("Name"))
    ?.trim()
    .split(/\s+/u);
const summaryParts = (doc: Lines) =>
  lines(doc)
    .slice(
      0,
      lines(doc).findIndex((line) => line.includes("Name")),
    )
    .filter(Boolean);

describe("Inventories state a shared value once", () => {
  it("moves a column every row shares into the summary, before what needs attention", () => {
    const doc = inventory([
      { name: "review", agents: "claude-code" },
      { name: "triage", agents: "claude-code" },
    ]);
    expect(tableHeaders(doc)).toEqual(["Name"]);
    expect(summaryParts(doc)).toEqual([
      "2 skills",
      "configured for claude-code",
      "1 needs attention",
    ]);
  });

  it("keeps a column whose rows differ", () => {
    const doc = inventory([
      { name: "review", agents: "claude-code" },
      { name: "triage", agents: "codex" },
    ]);
    expect(tableHeaders(doc)).toEqual(["Name", "Agents"]);
    expect(summaryParts(doc)).toEqual(["2 skills", "1 needs attention"]);
  });

  it("keeps the column of a single row, which shares nothing with another", () => {
    const doc = inventory([{ name: "review", agents: "claude-code" }]);
    expect(tableHeaders(doc)).toEqual(["Name", "Agents"]);
  });
});
