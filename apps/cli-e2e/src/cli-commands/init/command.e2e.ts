/**
 * E2E tests for the `axm init` command.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "../../utils.js";
import { LOCKFILE_VERSION, readLockfile } from "../../test-support/lockfile.js";

// Process evidence for this module is bound by the init.e2e.test.ts Vitest entrypoint.

const approvedProjectInit = [
  "init",
  "--yes",
  "--scope",
  "project",
  "--agent",
  "claude-code",
  "--non-interactive",
] as const;

describe("axm init", () => {
  describe("with --yes and --non-interactive", () => {
    it("creates the project contract at the workspace root", async () => {
      const temp = createTempDir();
      try {
        const result = await runCli(approvedProjectInit, { cwd: temp.path });

        expect(result.exitCode).toBe(0);

        const settings = JSON.parse(fs.readFileSync(path.join(temp.path, "axm.json"), "utf-8"));
        expect(settings.skills?.["axm"]).toEqual({
          source: "workspace",
          origin: "bundled",
        });
        expect(
          fs.existsSync(
            path.join(
              temp.path,
              "agent_extensions",
              "registry.agentxm.ai",
              "@agentxm",
              "skills",
              "axm",
              "src",
              "SKILL.md",
            ),
          ),
        ).toBe(true);
        expect(readLockfile(path.join(temp.path, "axm.lock")).version).toBe(LOCKFILE_VERSION);
      } finally {
        temp.cleanup();
      }
    });
  });

  describe("on initialized workspace", () => {
    it("does not change membership when rerun with a different explicit agent", async () => {
      const temp = createTempDir();
      try {
        const first = await runCli(approvedProjectInit, { cwd: temp.path });
        expect(first.exitCode, `${first.stderr}\n${first.stdout}`).toBe(0);
        const settingsPath = path.join(temp.path, "axm.json");
        const before = fs.readFileSync(settingsPath);

        const second = await runCli(
          ["init", "--scope", "project", "--agent", "cursor", "--yes", "--non-interactive"],
          {
            cwd: temp.path,
          },
        );

        expect(second.exitCode, `${second.stderr}\n${second.stdout}`).toBe(0);
        expect(fs.readFileSync(settingsPath)).toEqual(before);
      } finally {
        temp.cleanup();
      }
    });
  });

  describe("--non-interactive flag", () => {
    it("requires approval, explicit scope, and agents before writing", async () => {
      const temp = createTempDir();
      try {
        const result = await runCli(["init", "--non-interactive", "--json"], {
          cwd: temp.path,
        });

        expect(result.exitCode).toBe(2);
        expect(JSON.parse(result.stdout)).toMatchObject({
          ok: false,
          outcome: "blocked",
          result: {
            reason: "approval-required",
            changed: false,
          },
        });
        expect(fs.existsSync(path.join(temp.path, "axm.json"))).toBe(false);
      } finally {
        temp.cleanup();
      }
    });
  });
});
