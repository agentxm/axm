import { describe, expect, it } from "vitest";

import { paintText } from "../../screen/index.js";
import { lintDoc, type LintViewInput } from "./view.js";

const renderWarning = (options: Partial<LintViewInput>) =>
  paintText(
    lintDoc({
      findings: [
        {
          ruleId: "workspace/instructions-target-current",
          ruleDescription: "Instruction aliases match the source.",
          severity: "warning",
          title: "The instruction file is missing.",
          path: "CLAUDE.md",
          details: [],
          helps: [],
          fixable: true,
        },
      ],
      repaired: [],
      counts: { total: 1, errors: 0, warnings: 1, infos: 0 },
      driftBanner: [],
      scope: "project",
      fix: false,
      verbosity: "normal",
      exitCode: 0,
      ...options,
    }),
    { width: "unbounded", colors: false },
  ).join("\n");

describe("Lint recovery", () => {
  it("explains hidden warnings and shows a warning that caused a failing exit", () => {
    const quiet = renderWarning({ verbosity: "quiet" });
    expect(quiet).toContain("1 warning hidden");
    expect(quiet).not.toContain("No findings");
    const failed = renderWarning({ verbosity: "quiet", exitCode: 1 });
    expect(failed).toContain("CLAUDE.md");
    expect(failed).not.toContain("hidden");
  });

  it("keeps the selected workspace and names the specific repair", () => {
    const text = renderWarning({ workspace: "./app" });
    expect(text).toContain("axm lint --fix ./app");
    expect(text).toContain("Restore the instruction alias at CLAUDE.md");
  });

  it("does not suggest a working tree repair for a staged finding", () => {
    const staged = renderWarning({ staged: true });
    expect(staged).toContain("CLAUDE.md");
    expect(staged).not.toMatch(/--fix|fixable/u);
  });
});
