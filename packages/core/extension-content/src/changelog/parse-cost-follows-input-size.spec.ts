import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";

import { parseChangelogEntries, type ChangelogEntries } from "./index.js";

export const specification = defineSpecification({
  requirement: "changelog/entries/parse-cost-follows-input-size",
  title: "Changelog entries are read in time proportional to the file",
  statement:
    "When reading a package's root CHANGELOG.md, AXM shall take time proportional to the file's length whatever its line lengths, whitespace runs, closing sequences, or number of headings, so that it reads the entries of a 1 MiB changelog within one second.",
  class: "quality",
  characteristic: "performance",
  role: "interface",
  goals: ["trustworthy-distribution", "machine-automation"],
  methods: ["example"],
  derivedFrom: ["changelog/entries/headings-lead-with-a-version"],
  supersedes: [],
  assumptions: [
    "A changelog is publisher-authored text that reaches other workspaces through `axm update`, so its shape is chosen by whoever publishes it.",
  ],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "The evidence times adversarial 1 MiB files against a wall-clock budget rather than measuring growth across sizes; the shapes it samples took minutes to seconds under the quadratic reader this replaced.",
      retirementCondition:
        "A benchmark harness can assert growth rates for pure functions on the reference host.",
    },
  ],
});

const MEBIBYTE = 1024 * 1024;
const BUDGET_MS = 1_000;

/** A heading line padded with `run` until the document reaches 1 MiB. */
const padded = (prefix: string, run: string, suffix: string): string =>
  prefix + run.repeat(MEBIBYTE - prefix.length - suffix.length) + suffix;

const entry = (version: string, line: number, endLine: number) => ({
  version,
  level: 2,
  line,
  endLine,
});

describe("Changelog parse cost", () => {
  it.each<readonly [string, string, ChangelogEntries]>([
    [
      "spaces before a closing sequence",
      padded("## 1.0.0", " ", "##"),
      { entryLevel: 2, entries: [entry("1.0.0", 1, 1)] },
    ],
    [
      "spaces before a hash that does not close the heading",
      padded("## 1.0.0\n## notes", " ", "#x"),
      { entryLevel: 2, entries: [entry("1.0.0", 1, 1)] },
    ],
    [
      "tabs before a dated suffix",
      padded("## 1.0.0", "\t", "—\t2025-01-02"),
      { entryLevel: 2, entries: [entry("1.0.0", 1, 1)] },
    ],
  ])("reads a 1 MiB heading with %s within budget", (_, markdown, expected) => {
    const started = performance.now();
    const parsed = parseChangelogEntries(markdown);
    const elapsed = performance.now() - started;
    expect(parsed).toEqual(expected);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });

  it("reads 1 MiB of entry headings within budget", () => {
    const heading = "## 1.0.0\n";
    const count = Math.floor(MEBIBYTE / heading.length);
    const started = performance.now();
    const parsed = parseChangelogEntries(heading.repeat(count));
    const elapsed = performance.now() - started;
    expect(parsed.entries).toHaveLength(count);
    expect(parsed.entries.at(0)).toEqual(entry("1.0.0", 1, 1));
    expect(parsed.entries.at(-1)).toEqual(entry("1.0.0", count, count));
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
