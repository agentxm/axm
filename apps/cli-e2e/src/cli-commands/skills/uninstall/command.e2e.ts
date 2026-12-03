/**
 * E2E tests for the `axm skills uninstall` command.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli, SKILLS_REPO_FIXTURE } from "../../../utils.js";
import { readLockfile } from "../../../test-support/lockfile.js";

const installedCanonicalSkillDir = (workspacePath: string, name: string): string =>
  path.dirname(fs.realpathSync(path.join(workspacePath, ".claude", "skills", name)));

describe("axm skills uninstall", () => {
  it("uninstalls a skill from all agents", async () => {
    const temp = createTempDir();
    try {
      await runCli(
        ["setup", "--yes", "--scope", "project", "--non-interactive", "--agent", "claude-code"],
        {
          cwd: temp.path,
        },
      );

      await runCli(["skills", "install", SKILLS_REPO_FIXTURE, "--all"], {
        cwd: temp.path,
      });

      const canonicalSkillDir = installedCanonicalSkillDir(temp.path, "my-skill");
      const siblingSkillDir = installedCanonicalSkillDir(temp.path, "another-skill");
      expect(fs.existsSync(canonicalSkillDir)).toBe(true);

      const result = await runCli(["skills", "uninstall", "my-skill"], {
        cwd: temp.path,
      });

      expect(result.exitCode).toBe(0);
      expect(fs.existsSync(canonicalSkillDir)).toBe(false);
      expect(fs.existsSync(path.join(temp.path, ".claude", "skills", "my-skill"))).toBe(false);
      const lock = readLockfile(path.join(temp.path, "axm.lock"));
      expect(lock.skills?.["my-skill"]).toBeUndefined();
      expect(lock.skills?.["another-skill"]).toBeDefined();
      expect(fs.existsSync(siblingSkillDir)).toBe(true);
      const settings = JSON.parse(fs.readFileSync(path.join(temp.path, "axm.json"), "utf-8"));
      expect(settings.skills?.["my-skill"]).toBeUndefined();
    } finally {
      temp.cleanup();
    }
  });
});
