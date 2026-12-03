/**
 * E2E tests for the `axm lint` command: exit codes, human and machine channel
 * output, git-index views, and untouched on-disk and staged state observed
 * through the real CLI process.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

import { describe, expect, it } from "vitest";

import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "../../utils.js";
import { EMPTY_LOCKFILE } from "../../test-support/lockfile.js";

const writeJson = (file: string, value: unknown): void => {
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
};

const GIT_REPOSITORY_ENVIRONMENT_VARIABLES = new Set([
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_CONFIG",
  "GIT_CONFIG_COUNT",
  "GIT_CONFIG_PARAMETERS",
  "GIT_DIR",
  "GIT_GRAFT_FILE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
  "GIT_REPLACE_REF_BASE",
  "GIT_SHALLOW_FILE",
  "GIT_WORK_TREE",
]);

const isolatedGitEnvironment = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !GIT_REPOSITORY_ENVIRONMENT_VARIABLES.has(entry[0]),
    ),
  );

const git = (root: string, args: ReadonlyArray<string>): string =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    env: { ...isolatedGitEnvironment(), GIT_TERMINAL_PROMPT: "0" },
  });

const initializeGit = (root: string): void => {
  git(root, ["init", "--quiet"]);
  git(root, ["config", "user.email", "test@example.com"]);
  git(root, ["config", "user.name", "Test"]);
};

const isolatedMissingLockfileRules = {
  "skill/skill-md-present": "off",
  "skill/manifest-present": "off",
  "workspace/desired-state-reconcilable": "off",
  "workspace/configured-but-not-installed": "off",
  "workspace/skills-artifacts-correct": "off",
  "workspace/lockfile-valid": "warn",
};

describe("axm lint (e2e)", () => {
  describe("official AXM skill intent", () => {
    it("reports an undeclared official skill as informational and exits zero", async () => {
      const temp = createTempDir("axm-lint-opt-in-");
      try {
        const env = { HOME: temp.path, AXM_USER_HOME: temp.path, DO_NOT_TRACK: "1" };
        writeJson(path.join(temp.path, "axm.json"), {
          owner: "@test",
          agents: [],
          skills: {},
        });
        fs.writeFileSync(path.join(temp.path, "axm.lock"), EMPTY_LOCKFILE);

        const machine = await runCli(["lint", "--json"], { cwd: temp.path, env });
        expect(machine.exitCode, `${machine.stderr}\n${machine.stdout}`).toBe(0);
        const document = JSON.parse(machine.stdout);
        expect(document.ok).toBe(true);
        expect(document.result.findings).toEqual([
          expect.objectContaining({
            ruleId: "workspace/axm-skill-declared",
            severity: "info",
          }),
        ]);
        expect(document.result.summary).toEqual({
          total: 1,
          errors: 0,
          warnings: 0,
          infos: 1,
          exitCategory: "clean",
        });

        const files = ["axm.json", "axm.lock"];
        const before = files.map((file) => fs.readFileSync(path.join(temp.path, file), "utf8"));
        for (const preview of [true, false]) {
          const fixed = await runCli(
            ["lint", "--fix", ...(preview ? ["--preview"] : []), "--json"],
            { cwd: temp.path, env },
          );
          expect(fixed.exitCode, fixed.stdout + fixed.stderr).toBe(0);
          expect(JSON.parse(fixed.stdout)).toMatchObject({
            mode: preview ? "preview" : "apply",
            outcome: preview ? "previewed" : "no-op",
            result: { findings: document.result.findings },
          });
          expect(files.map((file) => fs.readFileSync(path.join(temp.path, file), "utf8"))).toEqual(
            before,
          );
        }

        // Findings are lint's primary result, so the human ledger is on stdout.
        const human = await runCli(["lint"], { cwd: temp.path, env });
        expect(human.exitCode, `${human.stderr}\n${human.stdout}`).toBe(0);
        expect(human.stdout).toContain("workspace/axm-skill-declared");
        expect(human.stdout).toContain("1 info");
        expect(human.stderr).not.toContain("workspace/axm-skill-declared");
      } finally {
        temp.cleanup();
      }
    });
  });

  it("keeps a freshly scaffolded skill clean in strict lint", async () => {
    const temp = createTempDir("axm-authored-lint-");
    try {
      const env = { HOME: temp.path, AXM_USER_HOME: temp.path, DO_NOT_TRACK: "1" };
      writeJson(path.join(temp.path, "axm.json"), { owner: "@test", agents: ["claude-code"] });
      const scaffold = await runCli(["skills", "new", "review", "--non-interactive"], {
        cwd: temp.path,
        env,
      });
      expect(scaffold.exitCode, `${scaffold.stderr}\n${scaffold.stdout}`).toBe(0);
      const lint = await runCli(["lint", "--strict", "--json"], { cwd: temp.path, env });
      expect(lint.exitCode, `${lint.stderr}\n${lint.stdout}`).toBe(0);
      const document = JSON.parse(lint.stdout);
      expect(document.ok).toBe(true);
      expect(document.result.findings).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ruleId: "workspace/managed-file-unowned" }),
        ]),
      );
    } finally {
      temp.cleanup();
    }
  });

  describe("configured local severity", () => {
    it("lowers a project error to warning and lets --strict own warning failure", async () => {
      const temp = createTempDir("axm-lint-severity-e2e-");
      try {
        const env = { HOME: temp.path, AXM_USER_HOME: temp.path, DO_NOT_TRACK: "1" };
        const setup = await runCli(
          ["setup", "--scope", "project", "--agent", "claude-code", "--yes", "--non-interactive"],
          { cwd: temp.path, env },
        );
        expect(setup.exitCode, `${setup.stderr}\n${setup.stdout}`).toBe(0);

        const settingsPath = path.join(temp.path, "axm.json");
        const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
        settings.skills = { ...settings.skills, demo: "@acme/skills/demo" };
        settings.lint = { rules: isolatedMissingLockfileRules };
        writeJson(settingsPath, settings);
        fs.rmSync(path.join(temp.path, "axm.lock"));

        const normal = await runCli(["lint", "--json"], { cwd: temp.path, env });
        expect(normal.exitCode, `${normal.stderr}\n${normal.stdout}`).toBe(0);
        const normalDocument = JSON.parse(normal.stdout);
        expect(normalDocument.ok).toBe(true);
        expect(normalDocument.result.findings).toEqual([
          expect.objectContaining({
            ruleId: "workspace/lockfile-valid",
            severity: "warning",
          }),
        ]);
        expect(normalDocument.result.summary).toEqual({
          total: 1,
          errors: 0,
          warnings: 1,
          infos: 0,
          exitCategory: "warnings",
        });

        const strict = await runCli(["lint", "--strict", "--json"], {
          cwd: temp.path,
          env,
        });
        expect(strict.exitCode, `${strict.stderr}\n${strict.stdout}`).toBe(1);
        const strictDocument = JSON.parse(strict.stdout);
        expect(strictDocument.ok).toBe(false);
        expect(strictDocument.result.findings).toEqual([
          expect.objectContaining({
            ruleId: "workspace/lockfile-valid",
            severity: "warning",
          }),
        ]);
        expect(strictDocument.result.summary).toEqual(normalDocument.result.summary);
      } finally {
        temp.cleanup();
      }
    });
  });

  describe("Git-index workspace view", () => {
    it("uses staged bytes instead of a valid unstaged settings file", async () => {
      const temp = createTempDir("axm-staged-settings-e2e-");
      try {
        initializeGit(temp.path);
        const setup = await runCli(
          ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
          {
            cwd: temp.path,
            env: { DO_NOT_TRACK: "1" },
          },
        );
        expect(setup.exitCode, `${setup.stderr}\n${setup.stdout}`).toBe(0);
        git(temp.path, ["add", "."]);
        git(temp.path, ["commit", "--quiet", "-m", "fixture"]);

        const settingsPath = path.join(temp.path, "axm.json");
        const validSettings = fs.readFileSync(settingsPath, "utf8");
        const stagedSettings = JSON.parse(validSettings);
        stagedSettings.skills = {
          ...stagedSettings.skills,
          demo: "@acme/skills/demo",
        };
        writeJson(settingsPath, stagedSettings);
        git(temp.path, ["add", "axm.json"]);
        fs.writeFileSync(settingsPath, validSettings);

        const statusBefore = git(temp.path, ["status", "--porcelain=v2", "-z"]);
        const indexBefore = git(temp.path, ["ls-files", "--stage", "-z"]);
        const result = await runCli(["lint", "--staged", "--json"], {
          cwd: path.join(temp.path, ".claude"),
          env: { DO_NOT_TRACK: "1" },
        });

        expect(result.exitCode).toBe(1);
        const document = JSON.parse(result.stdout);
        expect(document.result.input).toMatchObject({ view: "git-index" });
        expect(document.result.input.fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
        expect(document.result.input.fingerprint).not.toContain(temp.path);
        // Only the staged settings declare the Skill, and it has no accepted
        // resolution; that one fact is reported against the lockfile.
        expect(document.result.findings).toContainEqual(
          expect.objectContaining({
            ruleId: "workspace/skills-lockfile-aligned",
            message: expect.stringContaining("@acme/skills/demo"),
          }),
        );
        expect(git(temp.path, ["status", "--porcelain=v2", "-z"])).toBe(statusBefore);
        expect(git(temp.path, ["ls-files", "--stage", "-z"])).toBe(indexBefore);
        expect(fs.readFileSync(settingsPath, "utf8")).toBe(validSettings);
      } finally {
        temp.cleanup();
      }
    });
  });
});
