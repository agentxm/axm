import { fileURLToPath } from "node:url";
import type { InlineConfig } from "vitest/node";

/** The workspace root, which owns `test-results/` and the paths receipts name. */
const workspaceRoot = fileURLToPath(new URL("../../../", import.meta.url));

const reporterFile = (name: string): string => fileURLToPath(new URL(name, import.meta.url));

/**
 * Ends a failing run with what failed rather than with a report path, so a
 * suite that writes no receipts can still close on its failures.
 */
export const failureSummaryReporter: [string, { readonly repoRoot: string }] = [
  reporterFile("failure-summary-reporter.ts"),
  { repoRoot: workspaceRoot },
];

/**
 * Configure per-suite reporters for Vitest. Give each target a
 * distinct suite directory.
 *
 * @example
 * ```ts
 * import { makeTestReporting } from "@agentxm/test-reporting/reporting";
 * const config = {
 *   ...makeTestReporting({ project: "test-support" }),
 * };
 * ```
 */
export const makeTestReporting = ({
  project,
  suite = project,
}: {
  /** Nx project whose test target runs this configuration. */
  readonly project: string;
  /**
   * Results directory under `test-results/`; defaults to the project name so
   * `targetDefaults.test.outputs` matches. A project with more than one test
   * target names each suite distinctly.
   */
  readonly suite?: string | undefined;
}): Pick<InlineConfig, "outputFile" | "reporters"> => {
  const outputDirectory = `${workspaceRoot}test-results/${suite}/`;

  return {
    reporters: [
      "default",
      "junit",

      // Last, so a failing run ends with what failed rather than with a report path.
      failureSummaryReporter,
    ],
    outputFile: { junit: `${outputDirectory}junit.xml` },
  };
};
