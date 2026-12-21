import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { lintProject, lintServices } from "../test-helpers.js";
import { CLAUDE_CODE_SKILLS_DIR, makeOfficialAxmSkillWorkspace } from "../testing.js";

describe("Lint finding identity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect(
    "every machine finding names its invariant, subject, authority, evidence, and location",
    () => {
      const workspace = makeOfficialAxmSkillWorkspace("official-compatible");
      cleanups.push(workspace.cleanup);
      // One deterministic violation: the declared skill is missing from the
      // one agent the workspace configures.
      workspace.remove(`${CLAUDE_CODE_SKILLS_DIR}/axm`);

      return Effect.gen(function* () {
        const { document } = yield* lintProject(workspace);

        expect(document.findings.length).toBeGreaterThanOrEqual(1);
        const missingProjection = document.findings.filter(
          (finding) => finding.ruleId === "workspace/skills-artifacts-correct",
        );
        expect(missingProjection).toHaveLength(1);
        expect(missingProjection[0]).toMatchObject({
          ruleId: "workspace/skills-artifacts-correct",
          authority: "axm.json",
          observed: expect.stringContaining("axm"),
          expected: "Skill directories match each skill's enabled state across declared agents.",
          path: expect.stringContaining("axm.json"),
        });
        expect(missingProjection[0]?.observed).toContain("claude-code");
        expect(missingProjection[0]?.observed).toMatch(/missing/i);

        for (const finding of document.findings) {
          expect(finding.ruleId, "stable rule identity").toMatch(/^[a-z0-9-]+(\/[a-z0-9-]+)+$/);
          expect(finding.subject.length, `subject of ${finding.ruleId}`).toBeGreaterThan(0);
          expect(finding.authority.length, `authority of ${finding.ruleId}`).toBeGreaterThan(0);
          expect(finding.observed.length, `observed state of ${finding.ruleId}`).toBeGreaterThan(0);
          expect(
            finding.expected.length,
            `expected invariant of ${finding.ruleId}`,
          ).toBeGreaterThan(0);
          expect(finding.path.length, `location of ${finding.ruleId}`).toBeGreaterThan(0);
        }
      }).pipe(Effect.provide(lintServices(workspace)));
    },
  );
});
