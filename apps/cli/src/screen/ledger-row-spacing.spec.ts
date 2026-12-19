import { describe, expect, it } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";

import { ledger, paintText, paragraph } from "./paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/ledger-row-spacing",
  title: "A ledger groups each finding with its details and sets its totals apart",
  statement:
    "A ledger shall leave one blank line before folded totals and between independent rows when either spans multiple lines, keeping consecutive single-line entries, nested pack members and each row's explanation together.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics", "extension-adoption"],
  boundary: "memory",
  boundaryRationale: "The rendered lines expose the spacing at each terminal width.",
  methods: ["example"],
  derivedFrom: ["cli/ledger-width-relocates-values"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Ledger spacing", () => {
  it("sets each finding apart while keeping its explanation with it", () => {
    const findings = ledger({
      columns: [{ header: "Finding", role: "name" }],
      rows: [
        { mark: "error", cells: ["Stale lockfile"], reason: "One entry differs" },
        {
          mark: "warn",
          cells: ["Missing description"],
          children: [paragraph({ text: "Add a description" })],
        },
        { mark: "warn", cells: ["Missing alias"] },
      ],
    });
    expect(paintText([findings], { width: 80, colors: false }).map((line) => line.trim())).toEqual([
      "Finding",
      expect.stringContaining("Stale lockfile"),
      "One entry differs",
      "",
      expect.stringContaining("Missing description"),
      "Add a description",
      "",
      expect.stringContaining("Missing alias"),
    ]);
  });

  it.each([40, 120])("keeps the pack together and separates the totals at %i columns", (width) => {
    const changes = ledger({
      columns: [
        { header: "Extension", role: "name" },
        { header: "Status", role: "fixed" },
      ],
      rows: [
        { mark: "update", cells: ["skills/triage", "updated"] },
        { mark: "update", cells: ["@acme/packs/software-maintenance", "updated"] },
        { mark: "create", cells: ["skills/prune", "installed"], depth: 1 },
        { mark: "create", cells: ["skills/align", "installed"], depth: 1 },
      ],
      folds: [
        { mark: "unchanged", count: 28, noun: "unchanged" },
        { mark: "blocked", count: 2, noun: "blocked" },
      ],
    });
    const groups = paintText([changes], { width, colors: false }).join("\n").split("\n\n");
    expect(groups).toHaveLength(width === 40 ? 3 : 2);
    expect(groups.at(-2)).toMatch(/software-maintenance.*skills\/prune.*skills\/align/su);
    expect(groups.at(-1)).toMatch(/28 unchanged.*2 blocked/su);
  });
});
