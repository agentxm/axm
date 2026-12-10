import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";

const readJson = (filePath: string): Readonly<Record<string, unknown>> =>
  JSON.parse(fs.readFileSync(filePath, "utf8"));

const configureOwner = (workspacePath: string): void => {
  const settingsPath = path.join(workspacePath, "axm.json");
  const settings = readJson(settingsPath);
  fs.writeFileSync(settingsPath, `${JSON.stringify({ ...settings, owner: "@test" }, null, 2)}\n`);
};

describe("fork and native import", () => {
  it("imports without replacing native content, then forks the managed package", async () => {
    const temp = createTempDir();
    try {
      const setup = await runCli(
        ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stderr).toBe(0);
      configureOwner(temp.path);

      const nativeDir = path.join(temp.path, ".agents", "skills", "native-review");
      fs.mkdirSync(nativeDir, { recursive: true });
      const original =
        "---\nname: native-review\ndescription: Review code\n---\n\nNative instructions.\n";
      fs.writeFileSync(path.join(nativeDir, "SKILL.md"), original);

      const imported = await runCli(
        ["skills", "import", nativeDir, "@test/skills/native-review", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(imported.exitCode, `${imported.stderr}\n${imported.stdout}`).toBe(0);
      expect(fs.readFileSync(path.join(nativeDir, "SKILL.md"), "utf8")).toBe(original);

      const importedDir = path.join(temp.path, "skills", "native-review");
      expect(readJson(path.join(importedDir, "skill.json"))).toMatchObject({
        owner: "@test",
        type: "skill",
        name: "native-review",
        version: "0.1.0",
      });
      expect(fs.readFileSync(path.join(importedDir, "src", "SKILL.md"), "utf8")).toContain(
        "name: native-review",
      );
      expect(readJson(path.join(temp.path, "axm.json"))).toMatchObject({
        skills: {
          "native-review": {
            source: "workspace",
            enabled: false,
          },
        },
      });

      const forked = await runCli(
        [
          "fork",
          "workspace:@test/skills/native-review",
          "@test/skills/forked-review",
          "--non-interactive",
        ],
        { cwd: temp.path },
      );
      expect(forked.exitCode, forked.stderr).toBe(0);
      const forkedDir = path.join(temp.path, "skills", "forked-review");
      expect(readJson(path.join(forkedDir, "skill.json"))).toMatchObject({
        owner: "@test",
        type: "skill",
        name: "forked-review",
        version: "0.1.0",
      });
      expect(fs.readFileSync(path.join(forkedDir, "src", "SKILL.md"), "utf8")).toBe(original);
    } finally {
      temp.cleanup();
    }
  });

  it("imports symbolic MCP headers accepted by the configured native reader", async () => {
    const temp = createTempDir();
    try {
      const setup = await runCli(
        ["setup", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        { cwd: temp.path },
      );
      expect(setup.exitCode, setup.stderr).toBe(0);
      configureOwner(temp.path);
      fs.writeFileSync(
        path.join(temp.path, ".mcp.json"),
        JSON.stringify({
          mcpServers: {
            context: {
              type: "http",
              url: "https://mcp.example.test/context",
              headers: { Authorization: "Bearer ${CONTEXT_TOKEN}" },
            },
          },
        }),
      );
      const imported = await runCli(
        ["mcps", "import", "context", "@test/mcps/context", "--non-interactive", "--json"],
        { cwd: temp.path },
      );
      expect(imported.exitCode, imported.stdout + imported.stderr).toBe(0);
      expect(readJson(path.join(temp.path, ".mcp.json"))).toEqual({ mcpServers: {} });
      expect(readJson(path.join(temp.path, "mcps", "context", "mcp.json"))).toMatchObject({
        server: {
          remotes: [{ headers: [{ name: "Authorization", isRequired: true, isSecret: true }] }],
        },
      });
      expect(readJson(path.join(temp.path, "axm.json"))).toMatchObject({
        mcpServers: {
          context: {
            source: "workspace",
            enabled: false,
            bindings: [
              {
                target: { kind: "header", name: "Authorization" },
                value: { template: ["Bearer ", { env: "CONTEXT_TOKEN" }] },
              },
            ],
          },
        },
      });
    } finally {
      temp.cleanup();
    }
  });

  it.each(["mcps", "subagents"] as const)(
    "publishes the native output only when %s import explicitly enables the authored package",
    async (kind) => {
      for (const enabled of [false, true]) {
        const fixture = createTempDir();
        try {
          const run = (args: string[]) =>
            runCli([...args, "--non-interactive", "--json"], { cwd: fixture.path });
          const setup = await run([
            "setup",
            "--yes",
            "--scope",
            "project",
            "--agent",
            "claude-code",
          ]);
          expect(setup.exitCode, setup.stderr).toBe(0);
          configureOwner(fixture.path);
          const remote = { type: "http", url: "https://mcp.example.test/context" };
          const native =
            "---\nname: native-reviewer\ndescription: Review evidence\nmodel: fast\n---\n\nReview carefully.\n";
          const profile = path.join(fixture.path, "native-reviewer.md");
          const mcpFile = path.join(fixture.path, ".mcp.json");
          if (kind === "mcps")
            fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { context: remote } }));
          else fs.writeFileSync(profile, native);
          const imported = await run([
            kind,
            "import",
            kind === "mcps" ? "context" : "./native-reviewer.md",
            "@test/" + kind + "/imported",
            ...(kind === "subagents" ? ["--source-agent", "claude-code"] : []),
            ...(enabled ? ["--enable"] : []),
          ]);
          expect(imported.exitCode, imported.stdout + imported.stderr).toBe(0);
          const key = kind === "mcps" ? "mcpServers" : "subagents";
          const declaration = readJson(path.join(fixture.path, "axm.json"));
          expect(declaration).toMatchObject({
            [key]: {
              imported:
                enabled && kind === "subagents"
                  ? "workspace"
                  : { source: "workspace", ...(enabled ? {} : { enabled: false }) },
            },
          });
          if (kind === "mcps") {
            expect(readJson(mcpFile)).toMatchObject({
              mcpServers: enabled ? { imported: remote } : {},
            });
            expect(readJson(mcpFile)["mcpServers"]).not.toHaveProperty("context");
          } else {
            const output = path.join(fixture.path, ".claude", "agents", "native-reviewer.md");
            expect(fs.existsSync(output)).toBe(enabled);
            if (enabled) expect(fs.readFileSync(output, "utf8")).toContain("Review carefully.");
            expect(fs.readFileSync(profile, "utf8")).toBe(native);
          }
        } finally {
          fixture.cleanup();
        }
      }
    },
    120_000,
  );
});
