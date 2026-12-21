import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { lintProject, lintServices, ruleSeverityRows } from "../../test-helpers.js";
import {
  isolateOfficialAxmSkillRules,
  makeOfficialAxmSkillWorkspace,
  type OfficialAxmSkillState,
} from "../../testing.js";

// The built-CLI example this rule used to carry — that disabling the startup
// update check never hides a local compatibility finding — is a startup
// composition regression guard rather than a decision of this rule. It runs as
// ordinary process evidence in
// `apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts`.

const compatibilityError = [["workspace/axm-skill-compatible", "error"]] as const;

const cases: ReadonlyArray<{
  readonly state: OfficialAxmSkillState;
  readonly findings: ReadonlyArray<readonly [ruleId: string, severity: string]>;
  readonly succeeds: boolean;
}> = [
  { state: "official-missing", findings: compatibilityError, succeeds: false },
  { state: "official-registry", findings: compatibilityError, succeeds: false },
  {
    state: "official-registry-beside-compatible-copy",
    findings: compatibilityError,
    succeeds: false,
  },
  { state: "official-registry-compatible-beside-stale-copy", findings: [], succeeds: true },
  { state: "official-skewed", findings: compatibilityError, succeeds: false },
  { state: "official-authored", findings: compatibilityError, succeeds: false },
  { state: "official-compatible-prerelease", findings: [], succeeds: true },
  { state: "official-unreadable", findings: compatibilityError, succeeds: false },
];

describe("Declared official AXM skill", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(cases)("is held to compatibility when $state", (testCase) => {
    const workspace = makeOfficialAxmSkillWorkspace(testCase.state, {
      settings: { lint: { rules: isolateOfficialAxmSkillRules() } },
    });
    cleanups.push(workspace.cleanup);

    return Effect.gen(function* () {
      const result = yield* lintProject(workspace);

      expect(ruleSeverityRows(result.document.findings)).toEqual(testCase.findings);
      expect(result.document.summary.exitCategory).toBe(testCase.succeeds ? "clean" : "errors");
      expect(result.outcome).toBe(testCase.succeeds ? "success" : "fail");
    }).pipe(Effect.provide(lintServices(workspace)));
  });
});
