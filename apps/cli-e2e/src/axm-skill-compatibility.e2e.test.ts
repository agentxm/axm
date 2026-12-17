import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir, withoutLocalGitEnvironment } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";

const git = (root: string, args: ReadonlyArray<string>): string =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    env: {
      ...withoutLocalGitEnvironment(process.env),
      GIT_TERMINAL_PROMPT: "0",
    },
  });

const initializeGit = (root: string): void => {
  git(root, ["init", "--quiet"]);
  git(root, ["config", "user.email", "test@example.com"]);
  git(root, ["config", "user.name", "Test"]);
};

const skillMdPath = (root: string): string =>
  path.join(
    root,
    "agent_extensions",
    "registry.agentxm.ai",
    "@agentxm",
    "skills",
    "axm",
    "src",
    "SKILL.md",
  );

const removeCompatibilityRange = (content: string): string =>
  content
    .split("\n")
    .filter((line) => !line.includes("axm.sh/cli-version-range:"))
    .join("\n");

/** An older official-skill copy outside the selected canonical location. */
const writeStaleCopy = (root: string): void => {
  const staleRoot = path.join(root, "agent_extensions", "agentxm", "@agentxm", "skills", "axm");
  fs.mkdirSync(path.join(staleRoot, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(staleRoot, "skill.json"),
    JSON.stringify({ owner: "@agentxm", type: "skill", name: "axm", version: "0.0.1" }),
  );
  fs.writeFileSync(
    path.join(staleRoot, "src", "SKILL.md"),
    '---\nname: axm\ndescription: Stale copy.\nmetadata:\n  axm.sh/cli-version: "0.0.1"\n  axm.sh/cli-version-range: ">=0.0.1 <0.1.0"\n---\n',
  );
};

interface LintDocument {
  readonly result: {
    readonly findings: ReadonlyArray<{
      readonly ruleId: string;
      readonly path: string;
      readonly displayRoot: string;
    }>;
    readonly axmSkillCompatibility?: {
      readonly status: string;
      readonly recovery: { readonly steps: ReadonlyArray<{ readonly command: string }> };
    };
  };
}

const compatibilityFindings = (document: LintDocument) =>
  document.result.findings.filter(({ ruleId }) => ruleId === "workspace/axm-skill-compatible");

describe("AXM skill compatibility lifecycle", () => {
  it("offers one bundled recovery for a first-use workspace with a missing AXM skill", async () => {
    const temp = createTempDir("axm-missing-bundled-skill-");
    try {
      const options = { cwd: temp.path };
      const project = path.join(temp.path, "other project");
      fs.mkdirSync(project);
      fs.writeFileSync(
        path.join(project, "axm.json"),
        JSON.stringify({
          agents: ["antigravity"],
          skills: { axm: { source: "workspace", origin: "bundled" } },
        }),
      );
      const lint = await runCli(["-C", project, "lint"], options);
      expect(lint.exitCode).toBe(1);
      expect(lint.stdout).toContain("1 error");
      const sync = await runCli(["-C", project, "sync", "--preview"], options);
      expect(sync.exitCode).toBe(9);
      expect(sync.stderr).toContain("Cannot sync workspace");
      expect(sync.stderr).not.toMatch(/declare an owner|No reason was reported|sync plan: failed/u);
      const list = await runCli(["-C", project, "list"], options);
      for (const text of [lint.stdout, sync.stderr, list.stdout])
        expect(text).toContain(
          `axm skills install --bundled --directory '${project}' @agentxm/skills/axm`,
        );
      expect(fs.existsSync(skillMdPath(project))).toBe(false);
    } finally {
      temp.cleanup();
    }
  });

  it("recovers the selected skill beside a stale copy through the bundled install", async () => {
    const temp = createTempDir("axm-skill-stale-copy-e2e-");
    try {
      initializeGit(temp.path);
      const env = { DO_NOT_TRACK: "1" };
      const setup = await runCli(
        ["init", "--scope", "project", "--agent", "claude-code", "--yes", "--non-interactive"],
        { cwd: temp.path, env },
      );
      expect(setup.exitCode, `${setup.stderr}\n${setup.stdout}`).toBe(0);
      writeStaleCopy(temp.path);
      const skillPath = skillMdPath(temp.path);
      fs.writeFileSync(skillPath, removeCompatibilityRange(fs.readFileSync(skillPath, "utf8")));
      git(temp.path, ["add", "."]);
      git(temp.path, ["commit", "--quiet", "-m", "fixture"]);
      const lintJson = async (): Promise<LintDocument> => {
        const run = await runCli(["lint", "--json"], { cwd: temp.path, env });
        return JSON.parse(run.stdout);
      };

      const broken = await lintJson();
      const [finding, ...others] = compatibilityFindings(broken);
      expect(others).toEqual([]);
      expect(path.resolve(temp.path, finding?.displayRoot ?? "", finding?.path ?? "")).toBe(
        path.dirname(path.dirname(skillPath)),
      );
      const commands = broken.result.axmSkillCompatibility?.recovery.steps.map(
        ({ command }) => command,
      );
      expect(commands).toEqual([
        "axm skills install @agentxm/skills/axm --bundled --preview",
        "axm skills install @agentxm/skills/axm --bundled",
        "axm lint",
      ]);

      const statusBeforePreview = git(temp.path, ["status", "--porcelain"]);
      const preview = await runCli(
        ["skills", "install", "@agentxm/skills/axm", "--bundled", "--preview"],
        { cwd: temp.path, env },
      );
      expect(preview.exitCode, `${preview.stderr}\n${preview.stdout}`).toBe(0);
      expect(git(temp.path, ["status", "--porcelain"])).toBe(statusBeforePreview);

      const apply = await runCli(["skills", "install", "@agentxm/skills/axm", "--bundled"], {
        cwd: temp.path,
        env,
      });
      expect(apply.exitCode, `${apply.stderr}\n${apply.stdout}`).toBe(0);
      const repaired = await lintJson();
      expect(repaired.result.axmSkillCompatibility?.status).toBe("compatible");
      expect(compatibilityFindings(repaired)).toEqual([]);
      expect(fs.existsSync(path.join(temp.path, "agent_extensions", "agentxm"))).toBe(true);
    } finally {
      temp.cleanup();
    }
  });
});
