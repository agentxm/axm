import * as fs from "node:fs";
import * as http from "node:http";
import { startHttpFixture } from "@agentxm/test-support/http-fixture";
import * as path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { Keys } from "@agentxm/test-support/key-steps";

import { ptyIsSupported } from "@agentxm/test-support/pty";

import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCliUnderPty } from "./pty.js";
import { writeAuthoredSkill } from "./test-support/protected-state.js";
import { writeLocalSkillPackage } from "./test-support/spec-file-store.js";
import { runCli, writeUserDefaultRegistry } from "./utils.js";

const temporary: Array<{ readonly cleanup: () => void }> = [];
const tempDir = (prefix: string) => {
  const created = createTempDir(prefix);
  temporary.push(created);
  return created.path;
};

afterAll(() => {
  for (const created of temporary) created.cleanup();
});

/**
 * A workspace whose only mutation carries a confirmable risk: replacing an
 * authored package with a local source. It is the one plan that opens the
 * review gate, and nothing in it needs a registry.
 */
const gateWorkspace = () => {
  const home = tempDir("axm-pty-home-");
  const cwd = tempDir("axm-pty-workspace-");
  fs.writeFileSync(
    path.join(cwd, "axm.json"),
    JSON.stringify({
      owner: "@acme",
      agents: [],
      skills: { review: "workspace" },
      minimumReleaseAge: "0s",
    }),
  );
  writeAuthoredSkill(cwd, { name: "review", description: "Previous authored guidance." });
  writeLocalSkillPackage(cwd, { name: "review", body: "Selected replacement guidance." });
  return {
    home,
    cwd,
    authoredSkillExists: () => fs.existsSync(path.join(cwd, "skills", "review")),
    settings: (): unknown => JSON.parse(fs.readFileSync(path.join(cwd, "axm.json"), "utf8")),
  };
};

const demote = ["demote", "@acme/skills/review", "./vendor/review"];

const gateEnv = {
  AXM_NO_UPDATE_CHECK: "1",
};

describe.skipIf(!ptyIsSupported)("the review gate under a pseudo-terminal", () => {
  it("applies the plan when the gate is answered yes", async () => {
    const workspace = gateWorkspace();

    const result = await runCliUnderPty(demote, {
      home: workspace.home,
      cwd: workspace.cwd,
      columns: 100,
      rows: 30,
      env: gateEnv,
      actions: [{ awaiting: "Apply changes?" }, { send: "y" }],
    });

    expect(result.actions[0]?.matched, result.transcript).toBe(true);
    expect(result.exitCode, result.transcript).toBe(0);
    expect(workspace.settings()).toMatchObject({ skills: { review: "./vendor/review" } });
    expect(workspace.authoredSkillExists()).toBe(false);
    expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
    expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
  });

  it("shows the full risk before asking and leaves the workspace alone when declined", async () => {
    const workspace = gateWorkspace();

    const result = await runCliUnderPty(demote, {
      home: workspace.home,
      cwd: workspace.cwd,
      columns: 100,
      rows: 30,
      env: gateEnv,
      actions: [{ awaiting: "Apply changes?" }, { send: Keys.enter.sequence }],
    });
    const opened = result.actions[0];
    expect(opened?.matched, result.transcript).toBe(true);
    expect(opened?.emitted).toContain("@acme/skills/review");
    expect(result.transcript).toContain("(y/N)");
    expect(result.exitCode, result.transcript).toBe(0);
    expect(workspace.settings()).toMatchObject({ skills: { review: "workspace" } });
    expect(workspace.authoredSkillExists()).toBe(true);
    expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
    expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
  });

  it("leaves the workspace alone when the gate is interrupted", async () => {
    const workspace = gateWorkspace();

    const result = await runCliUnderPty(demote, {
      home: workspace.home,
      cwd: workspace.cwd,
      columns: 100,
      rows: 30,
      env: gateEnv,
      actions: [{ awaiting: "Apply changes?" }, { send: Keys.interrupt.sequence }],
    });

    expect(result.timedOut, result.transcript).toBe(false);
    expect(result.exitCode, result.transcript).toBe(0);
    expect(workspace.settings()).toMatchObject({ skills: { review: "workspace" } });
    expect(workspace.authoredSkillExists()).toBe(true);
    expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
    expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
  });
});

describe.skipIf(!ptyIsSupported)("axm prompts under a pseudo-terminal", () => {
  it("reviews the selected skills and the detected project agent together before setup", async () => {
    const source = tempDir("axm-pty-skills-");
    for (const name of ["draft", "review"]) {
      const directory = path.join(source, name);
      fs.mkdirSync(directory);
      fs.writeFileSync(
        path.join(directory, "SKILL.md"),
        `---\nname: ${name}\ndescription: Example ${name} skill.\n---\n# ${name}\n`,
      );
    }
    const home = tempDir("axm-pty-home-");
    const cwd = tempDir("axm-pty-workspace-");
    fs.mkdirSync(path.join(cwd, ".claude"));
    fs.mkdirSync(path.join(home, ".codemaker"));
    fs.mkdirSync(path.join(home, ".codex"));
    const result = await runCliUnderPty(["skills", "install", source, "--all"], {
      cwd,
      home,
      env: { PATH: tempDir("axm-pty-path-"), AXM_TELEMETRY: "0" },
      columns: 86,
      rows: 24,
      actions: [
        { awaiting: "Select agents" },
        { send: Keys.enter.sequence },
        { awaiting: "Project instructions" },
        { send: Keys.enter.sequence },
        { awaiting: "Set up project and install 2 skills?" },
        { send: "y" },
      ],
    });
    expect(result.exitCode, result.transcript).toBe(0);
    expect(result.transcript).toContain("Codemaker unavailable for project skills");
    const [before] = result.transcript.split("Set up project and install 2 skills?", 2);
    expect(before).toMatch(/Skills\s+draft and review/u);
    expect(before).toMatch(/Workspace changes\s+\+\s+axm\.json\s+Configure Claude Code/u);
    expect(before).toMatch(/Telemetry is off\.\n\n/u);
    // A slower check can paint one progress frame, beside or in place of the
    // blank line that sets the summary apart.
    expect(before).toMatch(
      /AGENTS\.md \(recommended\)\n(?:\n|\n?\r?[\u2800-\u28ff][^\n]*\n)[^\n]*Installation summary/u,
    );
    expect(before?.match(/Install bundled AXM skill/gu)).toHaveLength(1);
    expect(before).toContain(".claude/skills/");
    // A slower install can emit progress before the receipt.
    expect(result.transcript).toMatch(/install 2 skills\?[^\n]*yes\n\n[^\n]/u);
    const receipt = result.transcript.split("Installed 2 skills for Claude Code")[1];
    expect(receipt).toMatch(/\+\s+skills\/draft\s+installed/u);
    expect(receipt).toMatch(/\+\s+skills\/review\s+installed/u);
    expect(receipt).toContain(".agents/skills/");
    expect(receipt).toContain(".claude/skills/");
    expect(receipt).not.toMatch(/Next|axm skills list/u);
    for (const name of ["draft", "review"]) {
      expect(fs.existsSync(path.join(cwd, ".claude/skills", name, "SKILL.md"))).toBe(true);
    }
    expect(fs.existsSync(path.join(cwd, ".claude/skills/axm/SKILL.md"))).toBe(true);
    for (const args of [["lint"], ["sync", "--preview"]]) {
      const check = await runCli(args, { cwd, env: { HOME: home, AXM_USER_HOME: home } });
      expect(check.exitCode, `${check.stderr}\n${check.stdout}`).toBe(0);
      if (args[0] === "sync") expect(check.stdout).toContain("Nothing to sync");
    }
    expect(JSON.parse(fs.readFileSync(path.join(cwd, "axm.json"), "utf8"))).toMatchObject({
      agents: ["claude-code"],
    });
    expect(result.rawModeRestored).toBe(true);
    expect(result.cursorRestored).toBe(true);
  });

  it("keeps a long skill description on its focused row in a narrow terminal", async () => {
    const source = tempDir("axm-pty-skills-");
    for (const name of ["draft", "review"]) {
      const directory = path.join(source, name);
      fs.mkdirSync(directory);
      fs.writeFileSync(
        path.join(directory, "SKILL.md"),
        `---\nname: ${name}\ndescription: Write clear guidance for every contributor to the project. More detail.\n---\n`,
      );
    }
    const result = await runCliUnderPty(["skills", "install", source], {
      home: tempDir("axm-pty-home-"),
      cwd: tempDir("axm-pty-workspace-"),
      columns: 60,
      rows: 16,
      actions: [
        { awaiting: "Select skills" },
        { send: Keys.down.sequence },
        { send: Keys.down.sequence },
        { send: Keys.interrupt.sequence },
      ],
    });
    const [opened, , focused] = result.actions;
    expect(opened?.emitted, result.transcript).toContain("Select all 2 skills");
    expect(focused?.emitted).toContain("Write clear guidance");
    expect(focused?.emitted).toContain("…");
    expect(focused?.emitted).not.toContain("to the project");
    expect(result.exitCode, result.transcript).toBe(0);
    expect(result.cursorRestored).toBe(true);
  });

  it("decodes keys in the agent selection and restores the terminal on interrupt", async () => {
    const result = await runCliUnderPty(["init", "--scope", "project"], {
      home: tempDir("axm-pty-home-"),
      cwd: tempDir("axm-pty-workspace-"),
      env: { PATH: tempDir("axm-pty-path-") },
      columns: 80,
      rows: 30,
      actions: [
        { awaiting: "Select agents" },
        { send: Keys.down.sequence },
        { send: Keys.down.sequence },
        { send: Keys.space.sequence },
        { send: Keys.interrupt.sequence },
      ],
    });
    const [opened, , focused, toggled] = result.actions;
    expect(opened?.matched, result.transcript).toBe(true);
    expect(opened?.emitted).toContain("Select all ");
    expect(focused?.emitted).toContain("○");
    expect(toggled?.emitted).toContain("●");

    // Raw mode suppresses SIGINT, so the interrupt is the prompt's own quit
    // and the terminal has to come back from it.
    expect(result.timedOut, result.transcript).toBe(false);
    expect(result.exitCode, result.transcript).toBe(0);
    expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
    expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
  });
});

describe.skipIf(!ptyIsSupported)("setup's instructions source under a pseudo-terminal", () => {
  it("chooses from a list, refuses a bad file name, and writes nothing when declined", async () => {
    const cwd = tempDir("axm-pty-workspace-");
    const refused = "/abs.md";

    const result = await runCliUnderPty(["init", "--scope", "project"], {
      home: tempDir("axm-pty-home-"),
      cwd,
      columns: 100,
      rows: 30,
      actions: [
        { awaiting: "Select agents" },
        { send: Keys.down.sequence },
        { send: Keys.down.sequence },
        { send: Keys.space.sequence },
        { send: Keys.enter.sequence },
        { awaiting: "Project instructions" },
        // Up wraps to unmanaged, then the custom file choice.
        { send: Keys.up.sequence },
        { send: Keys.up.sequence },
        { send: Keys.enter.sequence },
        { awaiting: "Instructions file name" },
        { send: refused },
        { send: Keys.enter.sequence },
        { awaiting: "Enter a path relative to the project root." },
        ...Array.from({ length: refused.length }, () => ({ send: Keys.backspace.sequence })),
        { send: "docs/AGENTS.md" },
        { send: Keys.enter.sequence },
        { awaiting: "Initialize workspace for 1 agent?" },
        { send: "n" },
      ],
    });

    for (const outcome of result.actions) {
      expect(outcome.matched, `${JSON.stringify(outcome.action)}\n${result.transcript}`).toBe(true);
    }
    expect(result.transcript).toContain("AGENTS.md");
    expect(result.transcript).toContain("recommended");
    expect(result.transcript).toContain("Choose another file");
    expect(result.transcript).toContain("Enter a path relative to the project root.");
    expect(result.transcript).toContain("docs/AGENTS.md");
    // A new project reviews all three creations and the deferred instructions before approval.
    expect(result.transcript).toContain("Initializing workspace\n  in ");
    expect(result.transcript).toMatch(/Workspace changes\s+\+ +axm\.json +Configure/u);
    expect(result.transcript).toContain("Lock extension versions");
    expect(result.transcript.match(/Install bundled AXM skill/gu)).toHaveLength(1);
    expect(result.transcript).toMatch(/ {3}docs\/AGENTS\.md +\S/u);

    // Declining the plan writes nothing, says so, and the terminal comes back.
    expect(result.transcript).toMatch(/Initialize workspace for 1 agent\?.*no/u);
    expect(result.transcript).toMatch(/Cancelled\n +no changes made/u);
    expect(result.timedOut, result.transcript).toBe(false);
    expect(fs.existsSync(path.join(cwd, "axm.json"))).toBe(false);
    expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
    expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
  });
});

/**
 * A Registry whose device authorization never completes, so a wait on it
 * stands open until the person watching it does something. Nothing here opens
 * a browser or touches the clipboard: the sign-in is started by a separate
 * machine-mode invocation, and the bounded wait only resumes it.
 */
const startPendingDeviceAuthServer = async () => {
  const sendJson = (response: http.ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const address = server.address();
    if (address === null || typeof address === "string") {
      sendJson(response, 500, { error: "server_address_unavailable" });
      return;
    }
    if (request.method === "POST" && pathname === "/v1/auth/device/code") {
      const verificationUri = `http://127.0.0.1:${String(address.port)}/device`;
      sendJson(response, 200, {
        device_code: "device-secret",
        user_code: "ABCD-1234",
        verification_uri: verificationUri,
        verification_uri_complete: `${verificationUri}?user_code=ABCD-1234`,
        interval: 1,
        expires_in: 900,
      });
      return;
    }
    if (request.method === "POST" && pathname === "/v1/auth/token") {
      sendJson(response, 400, {
        kind: "TokenOAuthError",
        error: "authorization_pending",
        error_description: "authorization_pending",
      });
      return;
    }
    sendJson(response, 404, { error: "not_found" });
  });

  return startHttpFixture(server);
};

describe.skipIf(!ptyIsSupported)("a wait under a pseudo-terminal", () => {
  it("shows the expiry time and available keys, and hands the terminal back when it is stopped", async () => {
    const auth = await startPendingDeviceAuthServer();
    const home = tempDir("axm-pty-home-");
    const cwd = tempDir("axm-pty-workspace-");
    writeUserDefaultRegistry(home, auth.url);
    const env = {
      AXM_NO_UPDATE_CHECK: "1",
      // Keep both processes in the temporary home when a loopback port is reused.
      SSH_TTY: "/dev/axm-e2e",
      // A wait only counts down and takes keys where the region animates, and
      // this suite otherwise keeps NO_COLOR for a stable transcript.
      NO_COLOR: "",
    };

    try {
      const started = await runCli(["login", "--device-code", "--json", "--non-interactive"], {
        env: { HOME: home, AXM_USER_HOME: home, ...env, NO_COLOR: "1" },
      });
      expect(started.exitCode, started.stdout + started.stderr).toBe(13);
      expect(JSON.parse(started.stdout)).toMatchObject({
        ok: false,
        mode: "apply",
        outcome: "pending-human",
        result: {
          status: "pending-human",
          blockedOn: "human",
          retryable: true,
          flow: "started",
          userCode: "ABCD-1234",
          verificationUriComplete: `${auth.url}/device?user_code=ABCD-1234`,
        },
      });

      const result = await runCliUnderPty(["login", "--device-code", "--wait-for-human", "300"], {
        home,
        cwd,
        columns: 100,
        rows: 30,
        env,
        actions: [{ awaiting: "Waiting for you to sign in" }, { send: Keys.escape.sequence }],
      });

      const [opened] = result.actions;
      expect(opened?.matched, result.transcript).toBe(true);
      expect(result.transcript).toContain("To sign in, open this link in a browser:");
      expect(result.transcript).toContain("Make sure it shows the code");
      expect(result.transcript).toContain("ABCD-1234");
      expect(result.transcript).toContain(`${auth.url}/device?user_code=ABCD-1234`);
      expect(opened?.emitted).toContain("expires");
      expect(opened?.emitted).toContain("o to open");
      expect(opened?.emitted).toContain("c to copy");
      expect(opened?.emitted).toContain("esc to stop");

      // Stopping the wait leaves the sign-in itself untouched, says how long
      // the code is still good for, and names the command that resumes it.
      expect(result.transcript).toContain("Stopped waiting. The code is still good for");
      expect(result.timedOut, result.transcript).toBe(false);
      expect(result.exitCode, result.transcript).toBe(16);
      expect(result.transcript).toContain(
        `axm login --registry ${auth.url} --device-code --wait-for-human 300 --json`,
      );
      expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
      expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
    } finally {
      await auth.close();
    }
  });
});
