/**
 * E2E tests for `axm skills publish`.
 *
 * Task 17.3: Set up an extension, publish to a local registry, verify
 * archive and index.json in registry.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { createTempDir, withoutLocalGitEnvironment } from "@agentxm/client-e2e-utils";
import { runCli } from "../../../utils.js";
import { initRegistryWorkspace } from "../../../test-support/registry-workspace.js";

const git = (root: string, args: ReadonlyArray<string>): void => {
  execFileSync("git", args, {
    cwd: root,
    env: {
      ...withoutLocalGitEnvironment(process.env),
      GIT_TERMINAL_PROMPT: "0",
    },
  });
};

describe("axm skills publish", () => {
  describe("publish to local registry", () => {
    it("publishes an extension and creates archive + index.json in registry", async () => {
      const temp = createTempDir();
      const registryDir = createTempDir("axm-registry-");
      try {
        // Initialize workspace
        const { settingsPath } = await initRegistryWorkspace({
          path: temp.path,
          location: `file://${registryDir.path}`,
          owner: "@test",
        });
        const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
        settings.skills = {
          ...settings.skills,
          "my-publish-skill": "workspace",
        };
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

        // Manually create an authored package.
        const extensionDir = path.join(temp.path, "skills", "my-publish-skill");
        const srcDir = path.join(extensionDir, "src");
        fs.mkdirSync(srcDir, { recursive: true });

        // Create SKILL.md in src/ subdirectory
        fs.writeFileSync(
          path.join(srcDir, "SKILL.md"),
          '---\nname: "my-publish-skill"\ndescription: "A test skill"\n---\n\n# My Publish Skill\n',
        );

        // Create skill.json manifest at extension root
        const manifest = {
          owner: "@test",
          type: "skill",
          name: "my-publish-skill",
          version: "1.0.0",
        };
        fs.writeFileSync(
          path.join(extensionDir, "skill.json"),
          JSON.stringify(manifest, null, 2) + "\n",
        );

        // Publish the extension
        const publishResult = await runCli(["skills", "publish", "@test/skills/my-publish-skill"], {
          cwd: temp.path,
          env: { AXM_TOKEN: "e2e-test-token", NO_COLOR: "1" },
        });
        expect(publishResult.exitCode).toBe(0);

        // Verify index.json in registry
        const registryIndexPath = path.join(
          registryDir.path,
          "extensions",
          "@test",
          "skills",
          "my-publish-skill",
          "index.json",
        );
        expect(fs.existsSync(registryIndexPath)).toBe(true);

        const index = JSON.parse(fs.readFileSync(registryIndexPath, "utf-8"));
        expect(index.versions).toHaveLength(1);
        expect(index.versions[0].version).toBe("1.0.0");
        expect(index.versions[0].integrity).toMatch(/^sha512-[A-Za-z0-9+/]+=*$/);

        // Verify archive in registry
        const archivePath = path.join(
          registryDir.path,
          "extensions",
          "@test",
          "skills",
          "my-publish-skill",
          "1.0.0.zip",
        );
        expect(fs.existsSync(archivePath)).toBe(true);

        const archiveBytes = fs.readFileSync(archivePath);

        // Local content at a published version no longer matches the
        // registry archive; the version is still skipped as already published.
        fs.appendFileSync(path.join(srcDir, "SKILL.md"), "\nChanged after publication.\n");

        const skipped = await runCli(["skills", "publish", "my-publish-skill", "--json"], {
          cwd: temp.path,
          env: { AXM_TOKEN: "e2e-test-token" },
        });
        expect(skipped.exitCode, skipped.stderr).toBe(0);
        const skippedResult = JSON.parse(skipped.stdout).result;
        expect(skippedResult.execution.outcomes).toEqual([
          expect.objectContaining({
            name: "my-publish-skill",
            action: "skip",
            status: "success",
            reason: "version_already_published",
          }),
        ]);
        expect(skippedResult.counts).toMatchObject({ published: 0, alreadyPublished: 1 });

        const unchangedIndex = JSON.parse(fs.readFileSync(registryIndexPath, "utf-8"));
        expect(unchangedIndex.versions).toHaveLength(1);
        expect(fs.readFileSync(archivePath)).toEqual(archiveBytes);
      } finally {
        temp.cleanup();
        registryDir.cleanup();
      }
    });

    it("requires explicit acceptance when the archive differs from Git HEAD", async () => {
      const temp = createTempDir();
      const registryDir = createTempDir("axm-registry-");
      try {
        const { settingsPath } = await initRegistryWorkspace({
          path: temp.path,
          location: `file://${registryDir.path}`,
          owner: "@test",
        });
        const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
        settings.skills = { ...settings.skills, "git-source-review": "workspace" };
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

        const extensionDir = path.join(temp.path, "skills", "git-source-review");
        fs.mkdirSync(path.join(extensionDir, "src"), { recursive: true });
        fs.writeFileSync(
          path.join(extensionDir, "skill.json"),
          `${JSON.stringify({
            owner: "@test",
            type: "skill",
            name: "git-source-review",
            version: "1.0.0",
          })}\n`,
        );
        const skillPath = path.join(extensionDir, "src", "SKILL.md");
        fs.writeFileSync(
          skillPath,
          '---\nname: "git-source-review"\ndescription: "Review Git source"\n---\n\n# Git source review\n',
        );

        git(temp.path, ["init"]);
        git(temp.path, ["config", "user.email", "test@example.com"]);
        git(temp.path, ["config", "user.name", "Test"]);
        git(temp.path, ["add", "."]);
        git(temp.path, ["commit", "-m", "Initial source"]);
        fs.appendFileSync(skillPath, "\nChanged after commit.\n");

        const blocked = await runCli(
          ["skills", "publish", "@test/skills/git-source-review", "--json"],
          { cwd: temp.path, env: { AXM_TOKEN: "e2e-test-token" } },
        );
        expect(blocked.exitCode).not.toBe(0);
        expect(JSON.parse(blocked.stdout).result).toMatchObject({
          execution: {
            riskConditions: [
              {
                level: "override-required",
                requiredFlag: "--accept-warnings",
              },
            ],
            outcomes: [
              {
                status: "blocked",
                reason: "source_state_not_accepted",
                sourceState: {
                  status: "differs-from-head",
                  differences: [{ path: "src/SKILL.md", change: "modified" }],
                },
              },
            ],
          },
        });

        const registryIndexPath = path.join(
          registryDir.path,
          "extensions",
          "@test",
          "skills",
          "git-source-review",
          "index.json",
        );
        expect(fs.existsSync(registryIndexPath)).toBe(false);

        const accepted = await runCli(
          ["skills", "publish", "@test/skills/git-source-review", "--accept-warnings", "--json"],
          { cwd: temp.path, env: { AXM_TOKEN: "e2e-test-token" } },
        );
        expect(accepted.exitCode, `${accepted.stderr}\n${accepted.stdout}`).toBe(0);
        expect(fs.existsSync(registryIndexPath)).toBe(true);
      } finally {
        temp.cleanup();
        registryDir.cleanup();
      }
    });

    it("previews committed source as matching HEAD when the shell exports editors", async () => {
      const temp = createTempDir();
      const registryDir = createTempDir("axm-registry-");
      const binDir = createTempDir("axm-failing-git-");
      try {
        const { settingsPath } = await initRegistryWorkspace({
          path: temp.path,
          location: `file://${registryDir.path}`,
          owner: "@test",
        });
        const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
        settings.skills = { ...settings.skills, "editor-source-review": "workspace" };
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

        const extensionDir = path.join(temp.path, "skills", "editor-source-review");
        fs.mkdirSync(path.join(extensionDir, "src"), { recursive: true });
        fs.writeFileSync(
          path.join(extensionDir, "skill.json"),
          `${JSON.stringify({
            owner: "@test",
            type: "skill",
            name: "editor-source-review",
            version: "1.0.0",
          })}\n`,
        );
        fs.writeFileSync(
          path.join(extensionDir, "src", "SKILL.md"),
          '---\nname: "editor-source-review"\ndescription: "Review source with editors set"\n---\n\n# Editor source review\n',
        );

        git(temp.path, ["init"]);
        git(temp.path, ["config", "user.email", "test@example.com"]);
        git(temp.path, ["config", "user.name", "Test"]);
        git(temp.path, ["add", "."]);
        git(temp.path, ["commit", "-m", "Initial source"]);
        const head = execFileSync("git", ["rev-parse", "HEAD"], {
          cwd: temp.path,
          env: withoutLocalGitEnvironment(process.env),
          encoding: "utf-8",
        }).trim();

        const editors = {
          EDITOR: "true",
          VISUAL: "true",
          GIT_EDITOR: "true",
          GIT_SEQUENCE_EDITOR: "true",
        };
        const preview = ["skills", "publish", "@test/skills/editor-source-review", "--preview"];
        const matching = await runCli([...preview, "--json"], {
          cwd: temp.path,
          env: { AXM_TOKEN: "e2e-test-token", ...editors },
        });
        expect(matching.exitCode, `${matching.stderr}\n${matching.stdout}`).toBe(0);
        expect(JSON.parse(matching.stdout).result.execution.outcomes).toMatchObject([
          {
            sourceState: {
              basis: "git-head",
              status: "matches-head",
              revision: head,
              differences: [],
            },
          },
        ]);
        expect(fs.readdirSync(registryDir.path)).toEqual([]);

        fs.writeFileSync(
          path.join(binDir.path, "git"),
          `#!/bin/sh
printf '%s\\n' "fatal: controlled Git failure reading https://robot:s3cret-sentinel@example.test/repo.git" >&2
exit 128
`,
          { mode: 0o700 },
        );
        const failingGit = {
          ...editors,
          AXM_TOKEN: "e2e-test-token",
          PATH: `${binDir.path}${path.delimiter}${process.env["PATH"] ?? ""}`,
        };
        const reason =
          "fatal: controlled Git failure reading https://robot:[REDACTED]@example.test/repo.git";

        const failedJson = await runCli([...preview, "--json"], {
          cwd: temp.path,
          env: failingGit,
        });
        expect(failedJson.exitCode).not.toBe(0);
        expect(failedJson.stdout).not.toContain("s3cret-sentinel");
        const [outcome] = JSON.parse(failedJson.stdout).result.execution.outcomes;
        expect(outcome).toMatchObject({ status: "failed" });
        expect(outcome).not.toHaveProperty("sourceState");
        expect(outcome.message).toContain(reason);

        const failedHuman = await runCli(preview, { cwd: temp.path, env: failingGit });
        expect(failedHuman.exitCode).not.toBe(0);
        expect(`${failedHuman.stdout}\n${failedHuman.stderr}`).toContain(reason);
        expect(`${failedHuman.stdout}\n${failedHuman.stderr}`).not.toContain("s3cret-sentinel");
        expect(fs.readdirSync(registryDir.path)).toEqual([]);
      } finally {
        temp.cleanup();
        registryDir.cleanup();
        binDir.cleanup();
      }
    });
  });
});
