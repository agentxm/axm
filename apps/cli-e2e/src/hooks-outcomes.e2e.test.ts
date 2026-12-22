import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { createTempDir } from "@agentxm/e2e-utils";
import { runCli } from "./utils.js";

export const executionBinding = defineExecutionBinding({
  requirements: ["workspace/acknowledge-external-execution"],
  boundary: "process",
  rationale:
    "The compiled CLI renders source-derived Hook changes, refuses unattended first exposure and missing-registration restoration without the dedicated acknowledgment, and applies the same transitions with it.",
});

const writeJson = (filePath: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
};

const readJson = (filePath: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(filePath, "utf8"));

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const agentOutputStatuses = (stdout: string): ReadonlyArray<Readonly<Record<string, unknown>>> => {
  const document: unknown = JSON.parse(stdout);
  if (!isRecord(document) || !isRecord(document["result"])) return [];
  const units = document["result"]["units"];
  if (!Array.isArray(units)) return [];
  return units.flatMap((unit) => {
    if (!isRecord(unit) || !isRecord(unit["artifact"])) return [];
    const outcomes = unit["artifact"]["agentOutputStatuses"];
    return Array.isArray(outcomes) ? outcomes.filter(isRecord) : [];
  });
};

const snapshotTree = (root: string): Readonly<Record<string, string>> => {
  const snapshot: Record<string, string> = {};
  const visit = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(root, absolute);
      if (relative === ".axm" || relative.startsWith(`.axm${path.sep}`)) continue;
      if (entry.isDirectory()) {
        snapshot[relative] = "directory";
        visit(absolute);
      } else if (entry.isSymbolicLink()) {
        snapshot[relative] = `symlink:${fs.readlinkSync(absolute)}`;
      } else {
        snapshot[relative] = `file:${fs.readFileSync(absolute).toString("base64")}`;
      }
    }
  };
  visit(root);
  return snapshot;
};

const writeHook = (root: string, name: string): string => {
  const packageRoot = path.join(root, "fixtures", name);
  writeJson(path.join(packageRoot, "hook.json"), {
    owner: "@test",
    type: "hook",
    name,
    version: "1.0.0",
    bindings: { audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
    implementations: [
      {
        id: "claude",
        protocol: "claude-code",
        bindings: [
          {
            id: "audit",
            event: "PreToolUse",
            handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
          },
        ],
      },
      {
        id: "cursor",
        protocol: "cursor",
        bindings: [
          {
            id: "audit",
            event: "preToolUse",
            handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
          },
        ],
      },
    ],
  });
  fs.mkdirSync(path.join(packageRoot, "src"), { recursive: true });
  fs.writeFileSync(path.join(packageRoot, "src", "hook.sh"), "#!/usr/bin/env bash\n");
  return packageRoot;
};

describe("hook agent output statuses", () => {
  it("requires the execution acknowledgment for first exposure and restoration", async () => {
    const temp = createTempDir();
    try {
      const setup = await runCli(
        ["init", "--scope", "project", "--agent", "claude-code", "--yes", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stdout + setup.stderr).toBe(0);
      const settingsPath = path.join(temp.path, "axm.json");
      writeJson(settingsPath, {
        ...readJson(settingsPath),
        agents: ["claude-code", "cursor"],
      });
      const observational = writeHook(temp.path, "audit");

      const beforeInstall = snapshotTree(temp.path);
      const unacknowledged = await runCli(
        ["hooks", "install", observational, "--hook", "audit", "--json", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(unacknowledged.exitCode).not.toBe(0);
      expect(JSON.parse(unacknowledged.stdout)).toMatchObject({
        outcome: "blocked",
        result: {
          blocking: { class: "override-required" },
          riskConditions: expect.arrayContaining([
            expect.objectContaining({
              policy: "accept-execution-changes",
              requiredFlag: "--accept-execution-changes",
              executionChanges: [
                expect.objectContaining({ name: "audit", targets: ["claude-code", "cursor"] }),
              ],
            }),
          ]),
        },
      });
      expect(unacknowledged.stdout).toContain("bash src/hook.sh");
      expect(snapshotTree(temp.path)).toEqual(beforeInstall);

      const applied = await runCli(
        [
          "hooks",
          "install",
          observational,
          "--hook",
          "audit",
          "--json",
          "--non-interactive",
          "--accept-execution-changes",
        ],
        { cwd: temp.path },
      );
      expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
      expect(JSON.parse(applied.stdout)).toMatchObject({
        ok: true,
        outcome: "applied",
        mode: "apply",
        result: {
          contract: "plan-result-v4",
          counts: { total: 1, committed: 1, failed: 0, blocked: 0 },
        },
      });
      expect(agentOutputStatuses(applied.stdout)).toMatchObject([
        { name: "audit", agentId: "claude-code", outcome: "current", mechanism: "native" },
        {
          name: "audit",
          agentId: "cursor",
          outcome: "current",
          mechanism: "native",
        },
      ]);

      fs.rmSync(path.join(temp.path, ".claude", "settings.json"));
      const beforeRestore = snapshotTree(temp.path);
      const unacknowledgedRestore = await runCli(["sync", "--json", "--non-interactive"], {
        cwd: temp.path,
      });
      expect(unacknowledgedRestore.exitCode).not.toBe(0);
      expect(JSON.parse(unacknowledgedRestore.stdout)).toMatchObject({
        outcome: "blocked",
        result: { blocking: { class: "override-required" } },
      });
      expect(snapshotTree(temp.path)).toEqual(beforeRestore);

      const syncApply = await runCli(
        ["sync", "--json", "--non-interactive", "--accept-execution-changes"],
        {
          cwd: temp.path,
        },
      );
      expect(syncApply.exitCode, syncApply.stdout + syncApply.stderr).toBe(0);
      expect(
        agentOutputStatuses(syncApply.stdout).every(({ outcome }) => outcome === "current"),
      ).toBe(true);
      expect(fs.existsSync(path.join(temp.path, ".claude", "settings.json"))).toBe(true);
    } finally {
      temp.cleanup();
    }
  }, 120_000);
});
