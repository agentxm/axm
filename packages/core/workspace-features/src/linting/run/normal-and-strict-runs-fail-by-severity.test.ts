import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { lintProject, lintServices } from "../test-helpers.js";
import {
  CLAUDE_CODE_SKILLS_DIR,
  isolatedLintRules,
  makeOfficialAxmSkillWorkspace,
} from "../testing.js";
import type { LintRuleSeverity } from "@agentxm/extension-content/lint";

const targetRuleId = "workspace/skills-artifacts-correct";

const cases: ReadonlyArray<{
  readonly highest: "none" | "info" | "warning" | "error";
  readonly severity: LintRuleSeverity;
  readonly exitCategory: "clean" | "warnings" | "errors";
  readonly normalSucceeds: boolean;
  readonly strictSucceeds: boolean;
}> = [
  {
    highest: "none",
    severity: "off",
    exitCategory: "clean",
    normalSucceeds: true,
    strictSucceeds: true,
  },
  {
    highest: "info",
    severity: "info",
    exitCategory: "clean",
    normalSucceeds: true,
    strictSucceeds: true,
  },
  {
    highest: "warning",
    severity: "warn",
    exitCategory: "warnings",
    normalSucceeds: true,
    strictSucceeds: false,
  },
  {
    highest: "error",
    severity: "error",
    exitCategory: "errors",
    normalSucceeds: false,
    strictSucceeds: false,
  },
];

describe("Lint run outcome", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(cases)(
    "a highest finding severity of $highest decides the normal and strict outcomes",
    (testCase) => {
      const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
        settings: { lint: { rules: isolatedLintRules(targetRuleId, testCase.severity) } },
      });
      cleanups.push(workspace.cleanup);
      workspace.remove(`${CLAUDE_CODE_SKILLS_DIR}/axm`);

      return Effect.gen(function* () {
        const normal = yield* lintProject(workspace);
        const strict = yield* lintProject(workspace, { strict: true });

        expect(normal.document.summary.exitCategory).toBe(testCase.exitCategory);
        expect(strict.document.findings).toEqual(normal.document.findings);
        expect(strict.document.summary).toEqual(normal.document.summary);

        expect(normal.outcome).toBe(testCase.normalSucceeds ? "success" : "fail");
        expect(strict.outcome).toBe(testCase.strictSucceeds ? "success" : "fail");
      }).pipe(Effect.provide(lintServices(workspace)));
    },
  );
});
