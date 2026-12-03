import { createTempDir } from "@agentxm/client-e2e-utils";
import { snapshotHomeWithoutFailureRecords } from "./test-support/diagnostic-home-snapshot.js";
/**
 * Process-boundary evidence for the executable specification
 * `cli/invalid-workspace-state-gates-operations`, including its
 * workspace-construction-gate claims.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";
import { runCli, SKILLS_REPO_FIXTURE } from "./utils.js";

export const executionBinding = {
  requirements: ["cli/invalid-workspace-state-gates-operations"],
  boundary: "process",
  rationale:
    "Proves at the real process boundary what the in-memory harness cannot: the shipped command wiring routes sampled settings-writing command families through the settings gate without changing workspace or user state, machine stdout stays a valid document separated from stderr diagnostics, and exit codes are nonzero.",
} as const;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const expectMachineError = (stdout: string, stderr: string, settingsPath: string): void => {
  const document: unknown = JSON.parse(stdout);
  expect(isRecord(document)).toBe(true);
  if (!isRecord(document)) return;
  expect(document["ok"]).toBe(false);
  expect(document["code"]).toBe("validation");
  expect(JSON.stringify(document)).toContain(settingsPath);
  for (const line of stderr.split("\n").filter((candidate) => candidate.trim().length > 0)) {
    expect(() => JSON.parse(line)).not.toThrow();
  }
};

describe("project workspace settings validity prerequisite", () => {
  it("gates settings-writing command families and preserves state", async () => {
    const workspace = createTempDir("axm-settings-gate-workspace-");
    const userHome = createTempDir("axm-settings-gate-home-");
    const env = { HOME: userHome.path, AXM_USER_HOME: userHome.path };
    const projectSettingsPath = path.join(workspace.path, "axm.json");
    const userSettingsPath = path.join(userHome.path, ".axm", "workspace", "axm.json");

    try {
      const projectSetup = await runCli(
        ["setup", "--scope", "project", "--agent", "claude-code", "--yes", "--non-interactive"],
        { cwd: workspace.path, env },
      );
      expect(projectSetup.exitCode, projectSetup.stdout + projectSetup.stderr).toBe(0);
      const userSetup = await runCli(
        ["setup", "--scope", "user", "--agent", "claude-code", "--yes", "--non-interactive"],
        { cwd: workspace.path, env },
      );
      expect(userSetup.exitCode, userSetup.stdout + userSetup.stderr).toBe(0);

      const validProjectSettings = fs.readFileSync(projectSettingsPath, "utf8");
      const validUserSettings = fs.readFileSync(userSettingsPath, "utf8");
      const cases = [
        {
          name: "accept-warnings mutation cannot bypass the gate",
          settingsPath: projectSettingsPath,
          invalid: JSON.stringify({ agents: "claude-code" }),
          args: ["agents", "add", "opencode", "--accept-warnings", "--non-interactive", "--json"],
        },
        {
          name: "install lifecycle command cannot bypass the gate",
          settingsPath: userSettingsPath,
          invalid: "{ not-json",
          args: [
            "skills",
            "install",
            SKILLS_REPO_FIXTURE,
            "--skill",
            "my-skill",
            "--non-interactive",
            "--json",
          ],
        },
      ] as const;

      for (const testCase of cases) {
        fs.writeFileSync(testCase.settingsPath, testCase.invalid);
        const before = {
          project: snapshotTree(workspace.path),
          user: snapshotHomeWithoutFailureRecords(userHome.path),
        };

        const result = await runCli(testCase.args, { cwd: workspace.path, env });

        expect(result.exitCode, `${testCase.name}\n${result.stdout}${result.stderr}`).not.toBe(0);
        expect({
          project: snapshotTree(workspace.path),
          user: snapshotHomeWithoutFailureRecords(userHome.path),
        }).toEqual(before);
        expectMachineError(result.stdout, result.stderr, testCase.settingsPath);

        fs.writeFileSync(
          testCase.settingsPath,
          testCase.settingsPath === projectSettingsPath ? validProjectSettings : validUserSettings,
        );
      }
    } finally {
      workspace.cleanup();
      userHome.cleanup();
    }
  });
});
