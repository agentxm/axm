import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { lintProjectWithHome, lintServices } from "../../test-helpers.js";
import { isolatedLintRules, makeLintWorkspace } from "../../testing.js";

const RULE = "workspace/native-output-links-resolve";
describe("broken native outputs", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });
  it.effect("reports two missing links and one loop without collision warnings or writes", () => {
    const project = makeLintWorkspace({
      settings: {
        agents: ["claude-code", "codex", "opencode"],
        lint: {
          rules: {
            ...isolatedLintRules(RULE, undefined),
            "workspace/native-outputs-readable": "warn",
            "workspace/project-outputs-not-shadowed": "warn",
          },
        },
      },
      files: {
        ".claude/skills/axm/SKILL.md": "# skill",
        ".agents/skills/axm/SKILL.md": "# skill",
        ".opencode/skills/axm/SKILL.md": "# skill",
      },
    });
    const home = makeLintWorkspace();
    home.link(".claude/skills/axm", "missing");
    home.link(".agents/skills/axm", "missing");
    home.link(".claude/agents/loop.md", ".claude/agents/loop.md");
    cleanups.push(project.cleanup, home.cleanup);
    return Effect.gen(function* () {
      const before = [project.snapshot(), home.snapshot()];
      const { document } = yield* lintProjectWithHome(project, home.root);
      const broken = document.findings.filter((finding) => finding.ruleId === RULE);
      expect(broken).toHaveLength(2);
      expect(broken.every((finding) => finding.message.includes("../../missing"))).toBe(true);
      expect(
        document.findings.filter(
          (finding) => finding.ruleId === "workspace/native-outputs-readable",
        ),
      ).toHaveLength(1);
      expect(
        document.findings.filter(
          (finding) => finding.ruleId === "workspace/project-outputs-not-shadowed",
        ),
      ).toEqual([]);
      expect([project.snapshot(), home.snapshot()]).toEqual(before);
    }).pipe(Effect.provide(lintServices(project)));
  });
});
