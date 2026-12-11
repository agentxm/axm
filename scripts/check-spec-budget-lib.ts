/** Report the accumulated Vitest specification-file work of a complete test:spec run. */
import * as fs from "node:fs";
import * as path from "node:path";
import { readEvidenceRuns } from "@agentxm/test-reporting/specification-evidence";

const budgetSeconds = 360;

export const checkSpecificationBudget = (
  repoRoot: string,
  batches: ReadonlyMap<string, { readonly files: readonly string[] }>,
) => {
  const { runs } = readEvidenceRuns(repoRoot);
  let seconds = 0;
  for (const [task, batch] of batches) {
    const run = runs.find((r) => r.task && r.task.project + ":" + r.task.target === task);
    if (!run) throw new Error("Missing specification suite receipt for " + task);
    const report = path.join(repoRoot, "test-results", run.suite, "junit.xml");
    if (!fs.existsSync(report)) throw new Error("Missing specification times at " + report);
    const missing = new Set(batch.files);
    // Vitest names suites relative to its configured root (the scripts project
    // runs at scripts/). Account for every selected file exactly once.
    const xml = fs.readFileSync(report, "utf8");
    for (const match of xml.matchAll(
      /<testsuite\b[^>]*\bname="([^"]+\.spec\.ts)"[^>]*\btime="([0-9.]+)"/g,
    )) {
      const [, name, time] = match;
      const files = batch.files.filter((file) => file === name || file.endsWith("/" + name));
      const file = files[0];
      if (files.length !== 1 || !file || !missing.delete(file) || !Number.isFinite(Number(time)))
        throw new Error(
          "Unexpected or duplicate specification timing for " + name + " in " + report,
        );
      seconds += Number(time);
    }
    if (missing.size)
      throw new Error(
        "Missing specification times in " + report + " for " + [...missing].join(", "),
      );
  }
  if (!batches.size) throw new Error("No specification suites selected for the full budget.");
  const summary = `Specification files reported ${seconds.toFixed(1)}s across ${batches.size} suites (budget ${budgetSeconds}s).`;
  if (seconds > budgetSeconds) throw new Error(summary);
  return summary;
};
