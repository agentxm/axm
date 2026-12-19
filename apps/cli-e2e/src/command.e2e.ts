/**
 * E2E tests for the `axm` root command.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runCommand, createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";

describe("global text-output policy", () => {
  it.each([
    { mode: "verbose", args: ["--verbose"] },
    { mode: "debug", args: ["--debug"] },
  ])("redacts built-runtime defects in human mode for $mode", async ({ args }) => {
    const fixture = fileURLToPath(new URL("./fixtures/machine-output-defect.mjs", import.meta.url));
    const result = await runCommand(process.execPath, [fixture, ...args], {});

    expect(result.exitCode).not.toBe(0);
    expect(result.stdout).not.toContain("e2e-secret-sentinel");
    expect(result.stderr).not.toContain("e2e-secret-sentinel");
    expect(result.stderr).toContain("[REDACTED]");
  });
});

describe("application exit-code contract", () => {
  it.each([
    { code: "usage", exitCode: 2 },
    { code: "auth_required", exitCode: 13 },
  ] as const)(
    "emits the built-runtime discriminator and process status for $code",
    async ({ code, exitCode }) => {
      const fixture = fileURLToPath(new URL("./fixtures/app-error-exit.mjs", import.meta.url));
      const result = await runCommand(process.execPath, [fixture, code, "--json", "--quiet"], {});
      const document: unknown = JSON.parse(result.stdout);

      expect(result.exitCode).toBe(exitCode);
      expect(document).toMatchObject({ ok: false, code });

      if (code === "auth_required") {
        expect(document).toMatchObject({
          blockedOn: "human",
          action: { kind: "open-url" },
        });
      } else {
        expect(document).not.toHaveProperty("blockedOn");
      }
    },
  );

  it("reports no-op cache maintenance inside ordinary result envelopes", async () => {
    const home = createTempDir();
    try {
      for (const command of ["verify", "prune"] as const) {
        const maintenance = await runCli(["cache", command, "--json"], {
          env: { AXM_USER_HOME: home.path },
        });
        expect(maintenance.exitCode, maintenance.stdout + maintenance.stderr).toBe(0);
        expect(JSON.parse(maintenance.stdout)).toMatchObject({
          ok: true,
          mode: "apply",
          outcome: "no-op",
        });
      }
    } finally {
      home.cleanup();
    }
  });
});

describe("axm mcps", () => {
  it("keeps the inline MCP lifecycle idempotent and workspace state clean", async () => {
    const workspace = createTempDir();
    try {
      const setup = await runCli(
        ["init", "--yes", "--scope", "project", "--agent", "claude-code"],
        {
          cwd: workspace.path,
        },
      );
      expect(setup.exitCode).toBe(0);

      const addArgs = ["mcps", "add", "demo", "--command", "node", "--arg", "server.js", "--json"];
      const addPreview = await runCli([...addArgs.slice(0, -1), "--preview"], {
        cwd: workspace.path,
      });
      expect(addPreview.exitCode).toBe(0);
      expect(addPreview.stdout).toMatch(/Would configure 1 MCP connection/u);
      expect(addPreview.stdout).toMatch(/mcps\/demo\s+configure/u);
      expect(addPreview.stdout).not.toContain("install");
      const firstAdd = await runCli(addArgs, { cwd: workspace.path });
      const secondAdd = await runCli(addArgs, { cwd: workspace.path });
      expect(firstAdd.exitCode).toBe(0);
      expect(JSON.parse(firstAdd.stdout)).toMatchObject({ outcome: "applied" });
      expect(secondAdd.exitCode).toBe(0);
      expect(JSON.parse(secondAdd.stdout)).toMatchObject({ outcome: "no-op" });

      const lint = await runCli(["lint", "--json"], { cwd: workspace.path });
      expect(lint.exitCode).toBe(0);

      const nativeConfigPath = path.join(workspace.path, ".mcp.json");
      const nativeConfig = JSON.parse(fs.readFileSync(nativeConfigPath, "utf8"));
      nativeConfig.mcpServers.keep = { command: "node", args: ["keep.js"] };
      fs.writeFileSync(nativeConfigPath, `${JSON.stringify(nativeConfig, null, 2)}\n`);

      const uninstallArgs = ["mcps", "uninstall", "demo", "--json"];
      const removePreview = await runCli([...uninstallArgs.slice(0, -1), "--preview"], {
        cwd: workspace.path,
      });
      expect(removePreview.exitCode).toBe(0);
      expect(removePreview.stdout).toContain("Would remove 1 MCP connection");
      expect(removePreview.stdout).toMatch(/mcps\/demo\s+remove/u);
      const firstUninstall = await runCli(uninstallArgs, { cwd: workspace.path });
      const secondUninstall = await runCli(uninstallArgs, { cwd: workspace.path });
      expect(firstUninstall.exitCode).toBe(0);
      expect(JSON.parse(firstUninstall.stdout)).toMatchObject({
        outcome: "applied",
        result: { units: [{ agentOutputStatuses: [{ reasonCode: "mcp-absent" }] }] },
      });
      expect(secondUninstall.exitCode).toBe(0);
      expect(JSON.parse(secondUninstall.stdout)).toMatchObject({ outcome: "no-op" });

      const afterUninstall = JSON.parse(fs.readFileSync(nativeConfigPath, "utf8"));
      expect(afterUninstall.mcpServers.demo).toBeUndefined();
      expect(afterUninstall.mcpServers.keep).toEqual({ command: "node", args: ["keep.js"] });

      afterUninstall.mcpServers.second = { command: "node", args: ["second.js"] };
      const original = JSON.stringify(afterUninstall);
      fs.writeFileSync(nativeConfigPath, original);
      const adoption = await runCli(["mcps", "adopt", "--preview"], { cwd: workspace.path });
      expect(adoption.exitCode).toBe(0);
      expect(adoption.stdout).toContain("Would adopt 2 MCP connections");
      expect(fs.readFileSync(nativeConfigPath, "utf8")).toBe(original);
    } finally {
      workspace.cleanup();
    }
  });
});
