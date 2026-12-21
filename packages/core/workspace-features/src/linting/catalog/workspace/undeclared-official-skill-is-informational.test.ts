import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { lintProject, lintServices, ruleSeverityRows } from "../../test-helpers.js";
import {
  EXTRANEOUS_AXM_SKILL_PACKAGE_ROOT,
  FIXTURE_CLI_VERSION,
  FIXTURE_CLI_VERSION_RANGE,
  OFFICIAL_AXM_SKILL_PACKAGE_ROOT,
  isolateOfficialAxmSkillRules,
  makeOfficialAxmSkillWorkspace,
  officialAxmSkillPackage,
  type OfficialAxmSkillState,
} from "../../testing.js";

/**
 * Official-skill packages nothing declares: a compatible one where the
 * Registry would place it, and an incompatible one an older layout left.
 */
const incidentalOfficialContent = {
  ...officialAxmSkillPackage({
    packageRoot: OFFICIAL_AXM_SKILL_PACKAGE_ROOT,
    version: FIXTURE_CLI_VERSION,
    metadata: { cliVersion: FIXTURE_CLI_VERSION, cliVersionRange: FIXTURE_CLI_VERSION_RANGE },
  }),
  ...officialAxmSkillPackage({
    packageRoot: EXTRANEOUS_AXM_SKILL_PACKAGE_ROOT,
    version: "0.0.1",
    metadata: { cliVersion: "0.0.1", cliVersionRange: ">=0.0.1 <0.1.0" },
  }),
};

const cases: ReadonlyArray<{
  readonly state: OfficialAxmSkillState;
  readonly content: "no" | "incidental";
}> = [
  { state: "undeclared", content: "no" },
  { state: "undeclared", content: "incidental" },
  { state: "non-official", content: "no" },
];

describe("Undeclared official AXM skill", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(cases)(
    "is informational when the workspace is $state with $content official content",
    ({ state, content }) => {
      const workspace = makeOfficialAxmSkillWorkspace(state, {
        settings: { lint: { rules: isolateOfficialAxmSkillRules() } },
        ...(content === "incidental" ? { files: incidentalOfficialContent } : {}),
      });
      cleanups.push(workspace.cleanup);

      return Effect.gen(function* () {
        const result = yield* lintProject(workspace);

        expect(ruleSeverityRows(result.document.findings)).toEqual([
          ["workspace/axm-skill-declared", "info"],
        ]);
        expect(result.document.axmSkillCompatibility).toBeUndefined();
        expect(result.document.summary.exitCategory).toBe("clean");
        expect(result.outcome).toBe("success");
      }).pipe(Effect.provide(lintServices(workspace)));
    },
  );
});
