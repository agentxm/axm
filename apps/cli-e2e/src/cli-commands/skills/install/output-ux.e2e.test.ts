import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/e2e-utils";
import { runCli, copySkillsRepoFixture } from "../../../utils.js";

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog.
 */

describe("axm skills install output UX", () => {
  it("C-32: reports recipient agents and materialized locations in one JSON document", async () => {
    const temp = createTempDir();
    try {
      await runCli(
        ["init", "--yes", "--scope", "project", "--agent", "claude-code", "--agent", "cursor"],
        {
          cwd: temp.path,
        },
      );

      const result = await runCli(
        ["skills", "install", copySkillsRepoFixture(), "--skill", "my-skill", "--json"],
        {
          cwd: temp.path,
        },
      );

      expect(result.exitCode).toBe(0);
      const document = JSON.parse(result.stdout);
      expect(document.ok).toBe(true);
      expect(document.result.contract).toBe("plan-result-v4");
      expect(document.outcome).toBe("applied");
      expect(document.mode).toBe("apply");
      expect(document.result.counts).toEqual({
        total: 1,
        planned: 0,
        ready: 0,
        committed: 1,
        unchanged: 0,
        failed: 0,
        rolledBack: 0,
        blocked: 0,
        skipped: 0,
        cancelled: 0,
        interrupted: 0,
        warnings: 0,
      });
      expect(document.result.units).toHaveLength(1);
      const unit = document.result.units[0];
      // A label states its extension's type, so one ledger reads in one form.
      expect(unit.label).toBe("skills/my-skill");
      expect(unit.state).toBe("committed");
      expect(unit.artifact.change).toBe("created");
      expect(unit.artifact.agents).toEqual(["claude-code", "cursor"]);
      expect(unit.artifact.path).toBe(".agents/skills/my-skill");
      expect(unit.artifact.targets).toEqual([
        { path: ".claude/skills/my-skill", change: "created", agentIds: ["claude-code"] },
        { path: ".cursor/skills/my-skill", change: "created", agentIds: ["cursor"] },
      ]);
      expect(document.result.agentCoverage).toEqual({
        scope: "project",
        agents: ["claude-code", "cursor"],
      });
    } finally {
      temp.cleanup();
    }
  });
});
