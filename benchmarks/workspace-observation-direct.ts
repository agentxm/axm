/** Physical proof is attached to an exact case that independently checked the port, provider, or disk. */
import * as fs from "node:fs";
import * as path from "node:path";
import {
  captureEvidenceInputs,
  digestContent,
  readEvidenceRuns,
} from "@agentxm/test-reporting/specification-evidence";

const criteria = [
  "demand",
  "equivalence",
  "different-decisions",
  "repeat-cause",
  "correctness",
] as const;
export type Criterion = (typeof criteria)[number];
export interface NamedCase {
  readonly source: string;
  readonly name: string;
}
export interface DirectPath {
  readonly id: string;
  readonly routes: ReadonlyArray<string>;
  readonly production: ReadonlyArray<string>;
  readonly facts: string;
  readonly freshness: string;
  readonly work: string;
  readonly cases: ReadonlyArray<NamedCase & { readonly proves: ReadonlyArray<Criterion> }>;
}

export const passedTestCases = (repo: string) => {
  const inputs = captureEvidenceInputs(repo, { runtimeMode: "source", runtimeOutputs: [] });
  const evidence = readEvidenceRuns(repo);
  const cases = new Map<string, ReadonlyArray<string>>();
  const runs = evidence.runs.filter(
    (run) =>
      run.complete &&
      run.inputsStable &&
      run.inputs.runtimeResolved &&
      run.unhandledErrors === 0 &&
      run.inputs.revision === inputs.revision &&
      run.inputs.sourceDigest === inputs.sourceDigest,
  );
  for (const run of runs) {
    for (const file of run.files) {
      if (
        file.moduleFailed ||
        file.filtered ||
        file.tests === 0 ||
        file.tests !== file.passed ||
        file.passedCases?.length !== file.passed ||
        digestContent(fs.readFileSync(path.join(repo, file.source))) !== file.contentDigest
      )
        continue;
      cases.set(file.source, file.passedCases);
    }
  }
  const has = (test: NamedCase) =>
    (cases.get(test.source) ?? []).filter(
      (name) => name === test.name || name.endsWith(" > " + test.name),
    ).length > 0;
  return { has, cases, runs, issues: evidence.issues };
};

export const directResults = (
  paths: ReadonlyArray<DirectPath>,
  repo: string,
  routes: ReadonlySet<string>,
  passed: (test: NamedCase) => boolean,
) =>
  paths.map((entry) => {
    const unknownRoutes = entry.routes.filter((route) => !routes.has(route));
    const missingFiles = entry.production.filter((file) => !fs.existsSync(path.join(repo, file)));
    const cases = entry.cases.map((test) => ({ ...test, observed: passed(test) }));
    const missingCriteria = criteria.filter(
      (criterion) => !cases.some((test) => test.observed && test.proves.includes(criterion)),
    );
    return {
      ...entry,
      cases,
      missingCriteria,
      unknownRoutes,
      missingFiles,
      complete:
        missingCriteria.length === 0 &&
        unknownRoutes.length === 0 &&
        missingFiles.length === 0 &&
        cases.every((test) => test.observed),
    };
  });
