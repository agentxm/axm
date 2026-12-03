import * as fs from "node:fs";
import * as http from "node:http";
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

/** The row the caret stands on in the last frame of a list. */
const cursorRow = (frame: string): string => {
  const row = frame
    .split("\n")
    .filter((line) => line.startsWith(" ❯ "))
    .at(-1);
  if (row === undefined) throw new Error(`No cursor row in frame:\n${frame}`);
  return row.trim();
};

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

  it("shows the plan again on details, then leaves the workspace alone when declined", async () => {
    const workspace = gateWorkspace();

    const result = await runCliUnderPty(demote, {
      home: workspace.home,
      cwd: workspace.cwd,
      columns: 100,
      rows: 30,
      env: gateEnv,
      actions: [
        { awaiting: "Apply changes?" },
        { send: "d" },
        { awaiting: "Apply changes?" },
        { send: "n" },
      ],
    });

    const [, detailed, asked] = result.actions;
    // Details shows the plan again and asks once more without that choice.
    expect(detailed?.emitted, result.transcript).toContain("@acme/skills/review");
    expect(asked?.matched, result.transcript).toBe(true);
    expect(result.transcript.lastIndexOf("d  details")).toBeLessThan(
      result.transcript.lastIndexOf("Apply changes?"),
    );

    expect(result.exitCode, result.transcript).toBe(0);
    expect(result.transcript).toMatch(/✔ {3}Apply changes {2,}no/u);
    expect(result.transcript).not.toMatch(/✔ {3}Apply changes {2,}details/u);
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
  it("decodes keys in the agent selection and restores the terminal on interrupt", async () => {
    const result = await runCliUnderPty(["setup", "--scope", "project"], {
      home: tempDir("axm-pty-home-"),
      cwd: tempDir("axm-pty-workspace-"),
      env: { PATH: tempDir("axm-pty-path-") },
      columns: 80,
      rows: 30,
      actions: [
        { awaiting: "Select agents to configure" },
        { send: Keys.down.sequence },
        { send: "clau" },
        { send: Keys.space.sequence },
        { send: Keys.escape.sequence },
        { send: Keys.interrupt.sequence },
      ],
    });

    const [opened, moved, filtered, toggled] = result.actions;
    expect(opened?.matched, result.transcript).toBe(true);

    // An arrow arrives as an escape sequence and has to be decoded as one key.
    expect(cursorRow(moved?.emitted ?? "")).not.toBe(cursorRow(opened?.emitted ?? ""));

    // Space toggles the row the cursor sits on.
    const beforeToggle = cursorRow(filtered?.emitted ?? "");
    expect(beforeToggle).toMatch(/[◉◯]/u);
    expect(cursorRow(toggled?.emitted ?? "")).toBe(
      beforeToggle.replace(/[◉◯]/u, (mark) => (mark === "◉" ? "◯" : "◉")),
    );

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

    const result = await runCliUnderPty(["setup", "--scope", "project"], {
      home: tempDir("axm-pty-home-"),
      cwd,
      columns: 100,
      rows: 30,
      actions: [
        { awaiting: "Select agents to configure" },
        { send: "clau" },
        { send: Keys.space.sequence },
        { send: Keys.enter.sequence },
        { awaiting: "Sync instructions to the selected agents?" },
        { send: "y" },
        { awaiting: "Instructions source" },
        // The caret stops at the last option, so pressing past it lands there.
        ...Array.from({ length: 8 }, () => ({ send: Keys.down.sequence })),
        { send: Keys.enter.sequence },
        { awaiting: "Instructions file name" },
        { send: refused },
        { send: Keys.enter.sequence },
        { awaiting: "Enter a path relative to the project root." },
        ...Array.from({ length: refused.length }, () => ({ send: Keys.backspace.sequence })),
        { send: "docs/AGENTS.md" },
        { send: Keys.enter.sequence },
        { awaiting: "Apply setup?" },
        { send: "n" },
      ],
    });

    for (const outcome of result.actions) {
      expect(outcome.matched, `${JSON.stringify(outcome.action)}\n${result.transcript}`).toBe(true);
    }
    // The agent pick left one line naming what was picked.
    expect(result.transcript).toMatch(/✔ {3}Agents +\S/u);
    // The list opens under its question with the caret on the recommended
    // file, the caret moves with the arrows, and another file comes last.
    expect(result.transcript).toMatch(/❯ {3}AGENTS\.md +recommended/u);
    expect(result.transcript).toMatch(/❯ {3}CLAUDE\.md/u);
    expect(result.transcript).toMatch(/Other… +type a file name/u);
    // A refused name stays open with the reason in the attention mark.
    expect(result.transcript).toContain("▲   Enter a path relative to the project root.");
    // Each answered question leaves one line, and the refused name left none.
    expect(result.transcript).toMatch(/✔ {3}Instructions source +Other…/u);
    expect(result.transcript).toMatch(/✔ {3}Instructions file name +docs\/AGENTS\.md/u);
    expect(result.transcript).not.toMatch(/✔ {3}Instructions file name +\/abs\.md/u);

    // Setup opens with its title line, not a logo, and gates on a plan ledger.
    expect(result.transcript).toMatch(/Setting up AXM {2}in /u);
    expect(result.transcript).toMatch(/Target +Plan +Detail/u);
    expect(result.transcript).toMatch(/ {3}docs\/AGENTS\.md +\S/u);

    // Declining the plan writes nothing, says so, and the terminal comes back.
    expect(result.transcript).toMatch(/Apply setup +no/u);
    expect(result.transcript).toMatch(/Cancelled +no changes made/u);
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

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Expected TCP address");
  return {
    url: `http://127.0.0.1:${String(address.port)}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
};

describe.skipIf(!ptyIsSupported)("a wait under a pseudo-terminal", () => {
  it("shows the countdown and its keys, and hands the terminal back when it is stopped", async () => {
    const auth = await startPendingDeviceAuthServer();
    const home = tempDir("axm-pty-home-");
    const cwd = tempDir("axm-pty-workspace-");
    writeUserDefaultRegistry(home, auth.url);
    const env = {
      AXM_NO_UPDATE_CHECK: "1",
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
      // The brief printed the page and the code once; only the countdown and
      // its keys repaint beneath it.
      expect(result.transcript).toContain("To sign in, open this link in a browser:");
      expect(result.transcript).toContain("Make sure it shows the code");
      expect(result.transcript).toContain("ABCD-1234");
      expect(result.transcript).toContain(`${auth.url}/device?user_code=ABCD-1234`);
      expect(opened?.emitted).toContain("left");
      expect(opened?.emitted).toContain("o  open");
      expect(opened?.emitted).toContain("c  copy");
      expect(opened?.emitted).toContain("esc  stop");

      // Stopping the wait leaves the sign-in itself untouched, says how long
      // the code is still good for, and names the command that resumes it.
      expect(result.transcript).toContain("Stopped waiting. The code is still good for");
      expect(result.timedOut, result.transcript).toBe(false);
      expect(result.exitCode, result.transcript).toBe(16);
      expect(result.transcript).toContain("axm login --device-code --wait-for-human 300");
      expect(result.rawModeRestored, "raw mode was not handed back").toBe(true);
      expect(result.cursorRestored, "the cursor was left hidden").toBe(true);
    } finally {
      await auth.close();
    }
  });
});
