import { describe, expect, it } from "@effect/vitest";

import { entryVersionFromHeadingText, parseChangelogEntries } from "./index.js";

const versions = (markdown: string): ReadonlyArray<string> =>
  parseChangelogEntries(markdown).entries.map(({ version }) => version);

describe("Changelog entry headings", () => {
  it.each([
    ["## 0.4.0", ["0.4.0"]],
    ["## 0.4.0 — 2026-11-14", ["0.4.0"]],
    ["## 0.56.0 (2026-12-15)", ["0.56.0"]],
    ["## [1.2.0] - 2025-01-02", ["1.2.0"]],
    ["## [1.2.0](https://example.com/compare/v1.1.0...v1.2.0) (2025-01-02)", ["1.2.0"]],
    ["## [1.2.0](https://example.com/compare/v1.1.0...v1.2.0)", ["1.2.0"]],
    ["## 1.0.0-beta.1", ["1.0.0-beta.1"]],
    ["## Unreleased", []],
    ["## Candidate 0.2.0", []],
    ["## v1.0.0", []],
    ["## 0.4.0 notes", []],
    ["```md\n## 0.1.0\n```", []],
    ["Intro paragraph.\n\n    ## 0.1.0", []],
  ] as const)("reads %j as %j", (markdown, expected) => {
    expect(versions(markdown)).toEqual(expected);
  });

  it("reads a setext heading at its level", () => {
    expect(parseChangelogEntries("0.2.0\n---\n\nFixed.\n")).toEqual({
      entryLevel: 2,
      entries: [{ version: "0.2.0", level: 2, line: 1, endLine: 4 }],
    });
  });

  it("keeps 1.10.0 and 11.0.0 distinct", () => {
    expect(versions("## 1.10.0\n\n## 11.0.0\n")).toEqual(["1.10.0", "11.0.0"]);
  });

  it("takes level-one entries under a level-one title", () => {
    const parsed = parseChangelogEntries("# Changelog\n\n# 1.0.0\n\nFirst release.\n");
    expect(parsed.entryLevel).toBe(1);
    expect(parsed.entries.map(({ version }) => version)).toEqual(["1.0.0"]);
  });

  it("ends each entry before the next heading at its level or shallower", () => {
    const markdown = [
      "# Changelog",
      "",
      "## 0.2.0",
      "",
      "### 0.2.0 migration",
      "",
      "Steps.",
      "",
      "## 0.1.0",
      "",
      "First.",
      "",
    ].join("\n");
    expect(parseChangelogEntries(markdown)).toEqual({
      entryLevel: 2,
      entries: [
        { version: "0.2.0", level: 2, line: 3, endLine: 8 },
        { version: "0.1.0", level: 2, line: 9, endLine: 11 },
      ],
    });
  });

  it("finds no entry level in a file without version headings", () => {
    expect(parseChangelogEntries("# Changelog\n\n## Unreleased\n")).toEqual({
      entryLevel: null,
      entries: [],
    });
  });

  it.each([
    ["[0.3.0] - 2025-01-02", "0.3.0"],
    ["0.3.0 - 2025-01-02", "0.3.0"],
    ["  0.3.0\t—\t2025-01-02  ", "0.3.0"],
    ["[0.3.0](<https://example.com/a b>) - 2025-01-02", "0.3.0"],
    ["[0.3.0](https://example.com) notes", null],
    ["[0.3.0](https://example.com", null],
    ["[Release 0.3.0](https://example.com)", null],
    ["0.3.0 — 2025-1-2", null],
    ["0.3.0(2025-01-02)", null],
    ["Release 0.3.0", null],
  ] as const)("accepts the heading text %j as %j", (text, expected) => {
    expect(entryVersionFromHeadingText(text)).toBe(expected);
  });
});
