import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { lintProject, lintServices } from "../../test-helpers.js";
import {
  OFFICIAL_AXM_SKILL_PACKAGE_ROOT,
  isolateOfficialAxmSkillRules,
  makeOfficialAxmSkillWorkspace,
  type OfficialAxmSkillState,
} from "../../testing.js";

const bundledInstallPreview = "axm skills install @agentxm/skills/axm --bundled --preview";

const cases: ReadonlyArray<{
  readonly state: OfficialAxmSkillState;
  readonly compatibilityPresent: boolean;
  readonly reasonCode?: string;
  readonly recoveryAction?: string;
  readonly nextAction?: string | null;
}> = [
  { state: "undeclared", compatibilityPresent: false },
  { state: "non-official", compatibilityPresent: false },
  {
    state: "official-missing",
    compatibilityPresent: true,
    reasonCode: "axm-skill-missing",
    recoveryAction: "install-bundled-skill",
    nextAction: bundledInstallPreview,
  },
  {
    state: "official-registry",
    compatibilityPresent: true,
    reasonCode: "cli-version-incompatible",
    recoveryAction: "update-registry-skill",
    nextAction: "axm skills update axm --preview",
  },
  {
    state: "official-registry-compatible-beside-stale-copy",
    compatibilityPresent: true,
    recoveryAction: "none",
    nextAction: null,
  },
  {
    state: "official-skewed",
    compatibilityPresent: true,
    reasonCode: "skill-release-mismatch",
    recoveryAction: "install-bundled-skill",
    nextAction: bundledInstallPreview,
  },
  {
    state: "official-authored",
    compatibilityPresent: true,
    recoveryAction: "preserve-authored-skill",
    nextAction: "axm help upgrade",
  },
  {
    state: "official-unreadable",
    compatibilityPresent: true,
    recoveryAction: "install-bundled-skill",
    nextAction: bundledInstallPreview,
  },
];

describe("Official AXM skill compatibility result", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(cases)("names the reason and recovery when $state", (testCase) => {
    const workspace = makeOfficialAxmSkillWorkspace(testCase.state, {
      settings: { lint: { rules: isolateOfficialAxmSkillRules() } },
    });
    cleanups.push(workspace.cleanup);

    return Effect.gen(function* () {
      const result = yield* lintProject(workspace);
      const document = result.document;

      expect(Object.hasOwn(document, "axmSkillCompatibility")).toBe(testCase.compatibilityPresent);
      if (testCase.reasonCode !== undefined) {
        expect(document.axmSkillCompatibility?.reasonCode).toBe(testCase.reasonCode);
      }
      if (testCase.recoveryAction !== undefined) {
        expect(document.axmSkillCompatibility?.recovery).toMatchObject({
          action: testCase.recoveryAction,
          nextAction: testCase.nextAction,
        });
      }
    }).pipe(Effect.provide(lintServices(workspace)));
  });

  it.live("reports a missing bundled skill once and keeps other missing workspace findings", () => {
    const workspace = makeOfficialAxmSkillWorkspace("undeclared", {
      settings: {
        owner: "@acme",
        skills: { axm: { source: "workspace", origin: "bundled" }, review: "workspace" },
      },
    });
    cleanups.push(workspace.cleanup);
    return Effect.gen(function* () {
      const { document } = yield* lintProject(workspace);
      const missing = document.findings.filter(
        ({ ruleId }) => ruleId === "workspace/configured-but-not-installed",
      );
      expect(missing).toHaveLength(1);
      expect(missing[0]?.message).toContain("review");
      expect(
        document.findings.filter(({ ruleId }) => ruleId === "workspace/axm-skill-compatible"),
      ).toHaveLength(1);
      expect(document.axmSkillCompatibility?.recovery.action).toBe("install-bundled-skill");
    }).pipe(Effect.provide(lintServices(workspace)));
  });

  it.live("describes the selected package, not another copy on disk", () => {
    const workspace = makeOfficialAxmSkillWorkspace("official-registry-beside-compatible-copy", {
      settings: { lint: { rules: isolateOfficialAxmSkillRules() } },
    });
    cleanups.push(workspace.cleanup);

    return Effect.gen(function* () {
      const result = yield* lintProject(workspace);

      expect(result.document.axmSkillCompatibility).toMatchObject({
        source: "agentxm:@agentxm/skills/axm",
        skillVersion: "0.0.1",
        declaredCliVersionRange: ">=0.0.1 <0.1.0",
      });
      expect(result.document.findings.map(({ location }) => location?.file)).toEqual([
        `${workspace.root}/${OFFICIAL_AXM_SKILL_PACKAGE_ROOT}`,
      ]);
    }).pipe(Effect.provide(lintServices(workspace)));
  });

  it.live("routes an unselectable declared package to its canonical-state finding", () => {
    const workspace = makeOfficialAxmSkillWorkspace("official-registry-unaccepted");
    cleanups.push(workspace.cleanup);

    return Effect.gen(function* () {
      const result = yield* lintProject(workspace);
      const ruleIds = result.document.findings.map(({ ruleId }) => ruleId);

      expect(Object.hasOwn(result.document, "axmSkillCompatibility")).toBe(false);
      expect(ruleIds).toContain("workspace/skills-lockfile-aligned");
      expect(ruleIds).not.toContain("workspace/axm-skill-declared");
      expect(ruleIds).not.toContain("workspace/axm-skill-compatible");
    }).pipe(Effect.provide(lintServices(workspace)));
  });
});
