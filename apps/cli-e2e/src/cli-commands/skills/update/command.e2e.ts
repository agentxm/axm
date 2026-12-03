/**
 * E2E tests for the `axm skills update` command.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli, SKILLS_REPO_FIXTURE } from "../../../utils.js";
import { boundPackage, readLockfile } from "../../../test-support/lockfile.js";

const setupWorkspaceWithoutBundledSkill = async (cwd: string): Promise<void> => {
  const setup = await runCli(
    ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
    { cwd },
  );
  expect(setup.exitCode).toBe(0);

  const uninstall = await runCli(["skills", "uninstall", "axm"], { cwd });
  expect(uninstall.exitCode).toBe(0);
};

const copySkillsFixture = (cwd: string): string => {
  const source = path.join(cwd, "skills-source");
  fs.cpSync(SKILLS_REPO_FIXTURE, source, { recursive: true });
  return source;
};

const changeSkillSource = (source: string, name: string): void => {
  fs.appendFileSync(path.join(source, name, "src", "SKILL.md"), "\nSource update for E2E.\n");
};

const installedSkillContent = (cwd: string, name: string): string =>
  fs.readFileSync(path.join(cwd, ".claude", "skills", name, "SKILL.md"), "utf-8");

describe("axm skills update", () => {
  describe("--name filters correctly", () => {
    it("updates only the named skill when --name is provided", async () => {
      const temp = createTempDir();
      try {
        // Initialize and install both skills
        await setupWorkspaceWithoutBundledSkill(temp.path);

        const source = copySkillsFixture(temp.path);
        await runCli(["skills", "install", source, "--all"], {
          cwd: temp.path,
        });

        // Record lockfile state before update
        const lockPath = path.join(temp.path, "axm.lock");
        const lockBefore = readLockfile(lockPath);
        const settingsPath = path.join(temp.path, "axm.json");
        const settingsBefore = fs.readFileSync(settingsPath, "utf-8");

        changeSkillSource(source, "my-skill");
        changeSkillSource(source, "another-skill");

        // Update only my-skill
        const result = await runCli(["skills", "update", "my-skill"], {
          cwd: temp.path,
        });

        expect(result.exitCode).toBe(0);

        const lockAfter = readLockfile(lockPath);
        expect(boundPackage(lockAfter, "skills", "my-skill").tree).not.toBe(
          boundPackage(lockBefore, "skills", "my-skill").tree,
        );
        expect(lockAfter.skills?.["another-skill"]).toEqual(lockBefore.skills?.["another-skill"]);
        expect(boundPackage(lockAfter, "skills", "another-skill")).toEqual(
          boundPackage(lockBefore, "skills", "another-skill"),
        );
        expect(fs.readFileSync(settingsPath, "utf-8")).toBe(settingsBefore);
        expect(installedSkillContent(temp.path, "my-skill")).toContain("Source update for E2E.");
        expect(installedSkillContent(temp.path, "another-skill")).not.toContain(
          "Source update for E2E.",
        );
      } finally {
        temp.cleanup();
      }
    });
  });
});
