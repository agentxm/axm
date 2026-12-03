import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog;
 * cli-e2e deliberately has no code dependency on the specifications package.
 */
export const executionBinding = {
  requirements: [
    "cli/agents/add/records-membership-and-realizes-outputs",
    "cli/agents/remove/removes-membership-and-owned-outputs",
    "cli/agents/remove/preserves-unowned-agent-content",
  ],
  boundary: "process",
  rationale:
    "Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.",
} as const;

const readAgents = (workspace: string): ReadonlyArray<string> => {
  const settings: unknown = JSON.parse(fs.readFileSync(path.join(workspace, "axm.json"), "utf8"));
  if (typeof settings !== "object" || settings === null || !("agents" in settings)) return [];
  return Array.isArray(settings.agents)
    ? settings.agents.filter((agent): agent is string => typeof agent === "string")
    : [];
};

describe("atomic agent membership lifecycle", () => {
  it("previews and applies add/remove with installed extension artifacts and unowned files", async () => {
    const temp = createTempDir("axm-agent-membership-");
    try {
      const setup = await runCli(
        ["setup", "--scope", "project", "--agent", "claude-code", "--yes", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, `${setup.stderr}\n${setup.stdout}`).toBe(0);
      const opencodeSkill = path.join(temp.path, ".opencode", "skills", "axm");

      const addPreview = await runCli(["agents", "add", "opencode", "--preview", "--json"], {
        cwd: temp.path,
      });
      expect(addPreview.exitCode, `${addPreview.stderr}\n${addPreview.stdout}`).toBe(0);
      expect(JSON.parse(addPreview.stdout)).toMatchObject({
        ok: true,
        outcome: "previewed",
        mode: "preview",
        result: { contract: "plan-result-v4", counts: { failed: 0, blocked: 0 } },
      });
      expect(readAgents(temp.path)).toEqual(["claude-code"]);
      expect(fs.existsSync(opencodeSkill)).toBe(false);

      const add = await runCli(["agents", "add", "opencode", "--json"], {
        cwd: temp.path,
      });
      expect(add.exitCode, `${add.stderr}\n${add.stdout}`).toBe(0);
      expect(readAgents(temp.path)).toEqual(["claude-code", "opencode"]);
      expect(fs.existsSync(opencodeSkill)).toBe(true);
      const manualSkill = path.join(temp.path, ".opencode", "skills", "manual", "SKILL.md");
      fs.mkdirSync(path.dirname(manualSkill), { recursive: true });
      fs.writeFileSync(manualSkill, "# User-authored skill\n");

      const remove = await runCli(["agents", "remove", "opencode", "--json"], {
        cwd: temp.path,
      });
      expect(remove.exitCode, `${remove.stderr}\n${remove.stdout}`).toBe(0);
      expect(readAgents(temp.path)).toEqual(["claude-code"]);
      expect(fs.existsSync(opencodeSkill)).toBe(false);
      expect(fs.readFileSync(manualSkill, "utf8")).toBe("# User-authored skill\n");
      expect(fs.existsSync(path.join(temp.path, ".agents/skills/axm"))).toBe(true);
      expect(fs.existsSync(path.join(temp.path, ".claude/skills/axm"))).toBe(true);
    } finally {
      temp.cleanup();
    }
  });
});
