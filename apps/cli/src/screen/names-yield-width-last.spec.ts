import * as textFormat from "./paint-text.js";
import { describe, expect, it } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import type { Lines, LedgerColumn, LedgerRow } from "./doc.js";
import { paintText } from "./paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/names-yield-width-last",
  title: "A ledger preserves full names at every width",
  statement:
    "A ledger shall preserve the complete identity of each extension, including its publisher, and move the other fields below the name when the row cannot fit.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics", "extension-adoption"],
  boundary: "memory",
  boundaryRationale:
    "Layout is a pure function of a document and a terminal width, so the whole obligation is decided in memory.",
  methods: ["example"],
  derivedFrom: ["cli/ledger-width-relocates-values"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const COLUMNS: ReadonlyArray<LedgerColumn> = [
  { header: "Extension", role: "name" },
  { header: "Version", role: "fixed", priority: "preferred" },
  { header: "Status", role: "fixed", priority: "required" },
  { header: "Detail", role: "elastic", priority: "optional" },
];

const row = (name: string, detail: string): LedgerRow => ({
  mark: "update",
  cells: [name, "1.4.0", "updated", detail],
});

const ledgerOf = (rows: ReadonlyArray<LedgerRow>): Lines => [
  textFormat.ledger({ columns: COLUMNS, rows }),
];

const LONG = "@acme-enterprise/knowledge/effect-v4";
const SHORT = "@acme/skills/triage";

describe("A name yields width last", () => {
  it("shows every name whole while the line has width to give", () => {
    const lines = paintText(ledgerOf([row(LONG, "12 files"), row(SHORT, "3 files")]), {
      width: 100,
      colors: false,
    });
    expect(lines.join("\n")).toContain(LONG);
    expect(lines.join("\n")).toContain(SHORT);
  });

  it("shows every name whole even where an elastic column would rather have the width", () => {
    // The detail column can wrap onto more lines; the name cannot, so the
    // width goes to the name and the prose wraps.
    const wordy =
      "the registry did not answer within thirty seconds and the workspace was left as it was";
    const lines = paintText(ledgerOf([row(LONG, wordy), row(SHORT, wordy)]), {
      width: 100,
      colors: false,
    });
    expect(lines.join("\n")).toContain(LONG);
    expect(lines.join("\n")).toContain(SHORT);
  });

  it("keeps similarly named publishers distinct even when the terminal must wrap the identifier", () => {
    const names = ["@acme-enterprise/skills/audits/soc2-review", "@acme/skills/audits/soc2-review"];
    const doc = ledgerOf(names.map((name) => row(name, "12 files")));
    for (const width of [40, 60, 80, 100, 120]) {
      const lines = paintText(doc, { width, colors: false });
      for (const name of names) expect(lines.some((line) => line.includes(name))).toBe(true);
    }
  });

  it("keeps a finding readable at 40 columns", () => {
    const lines = paintText(ledgerOf([row("Description is missing", "12 locations")]), {
      width: 40,
      colors: false,
    });
    expect(lines.join("\n")).toContain("Description is missing");
    expect(lines.every((line) => line.length <= 40)).toBe(true);
  });
});
