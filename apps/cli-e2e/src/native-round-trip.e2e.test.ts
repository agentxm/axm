import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { EMPTY_LOCKFILE } from "./test-support/lockfile.js";
import { writeLocalSkillPackage } from "./test-support/spec-file-store.js";

export const executionBinding = {
  requirements: [
    "settings-contract/withdraws-new-settings-entries-exactly",
    "workspace/lockfile/withdraws-new-resolutions-exactly",
    "workspace/mcps/explicit-cleanup-preserves-unselected-state",
    "workspace/locations/container-receipts-require-continuous-identity",
    "cli/uninstall/preserves-unrelated-and-unowned-state",
  ],
  boundary: "process",
  rationale:
    "Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.",
} as const;

const write = (target: string, contents: string) => {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
};

const settings = (agent: string) =>
  `{"owner":"@acme","agents":["${agent}"],"skills":{},"mcpServers":{}}\r\n`;

const execute = async (
  fixture: ReturnType<typeof makeDirectoryFixture>,
  args: ReadonlyArray<string>,
) => {
  const result = await fixture.run([
    "-C",
    fixture.selected,
    ...args,
    "--non-interactive",
    "--json",
  ]);
  expect(result.exitCode, `${args.join(" ")}\n${result.stdout}${result.stderr}`).toBe(0);
  return result;
};

describe("new intent and precise withdrawal across CLI processes", () => {
  it("restores a Skill tree with authored empty containers", async () => {
    const fixture = makeDirectoryFixture();
    try {
      write(path.join(fixture.selected, "axm.json"), settings("claude-code"));
      const source = writeLocalSkillPackage(fixture.selected, { name: "review" });
      fs.mkdirSync(path.join(fixture.selected, ".claude", "skills"), { recursive: true });
      fs.mkdirSync(path.join(fixture.selected, ".axm"));
      // A lockfile is generated, so the baseline is one AXM itself wrote.
      write(path.join(fixture.selected, "axm.lock"), EMPTY_LOCKFILE);
      const before = snapshotTree(fixture.selected);
      await execute(fixture, ["install", source, "--skill", "review"]);
      expect(
        fs.readFileSync(
          path.join(fixture.selected, ".claude", "skills", "review", "SKILL.md"),
          "utf8",
        ),
      ).toContain("review");
      await execute(fixture, ["skills", "uninstall", "review"]);
      expect(snapshotTree(fixture.selected)).toEqual(before);
    } finally {
      fixture.cleanup();
    }
  });

  it("imported MCP intent does not acquire inverse cleanup authority over native containers", async () => {
    const fixture = makeDirectoryFixture();
    try {
      write(
        path.join(fixture.selected, "axm.json"),
        JSON.stringify({ owner: "@acme", agents: ["claude-code", "cursor"] }),
      );
      const original = path.join(fixture.selected, ".mcp.json");
      const propagated = path.join(fixture.selected, ".cursor", "mcp.json");
      write(
        original,
        '{"keep":"foreign","mcpServers":{"adopted":{"command":"node","args":["server.js"]}}}',
      );
      expect(fs.existsSync(propagated)).toBe(false);
      await execute(fixture, ["mcps", "adopt"]);
      for (const native of [original, propagated])
        expect(JSON.parse(fs.readFileSync(native, "utf8"))).toHaveProperty(
          "mcpServers.adopted.command",
          "node",
        );
      await execute(fixture, ["mcps", "uninstall", "adopted"]);
      for (const native of [original, propagated]) {
        expect(fs.statSync(native).isFile()).toBe(true);
        expect(JSON.parse(fs.readFileSync(native, "utf8"))).toMatchObject({ mcpServers: {} });
        expect(JSON.parse(fs.readFileSync(native, "utf8"))).not.toHaveProperty(
          "mcpServers.adopted",
        );
      }
      expect(JSON.parse(fs.readFileSync(original, "utf8"))).toHaveProperty("keep", "foreign");
      expect(fs.statSync(path.dirname(propagated)).isDirectory()).toBe(true);
      expect(
        JSON.parse(fs.readFileSync(path.join(fixture.selected, "axm.json"), "utf8")),
      ).not.toHaveProperty("mcpServers.adopted");
      expect(fs.existsSync(path.join(fixture.selected, ".axm", "projection-containers.json"))).toBe(
        false,
      );
    } finally {
      fixture.cleanup();
    }
  });

  it("preserves a new native container incarnation across CLI processes after its alias is retargeted", async () => {
    const fixture = makeDirectoryFixture();
    try {
      write(path.join(fixture.selected, "axm.json"), settings("claude-code"));
      const source = writeLocalSkillPackage(fixture.selected, { name: "review" });
      const sourceBefore = snapshotTree(source);
      await execute(fixture, ["install", source, "--skill", "review"]);
      const container = path.join(fixture.selected, ".claude", "skills");
      const original = path.join(fixture.root, "original-native");
      const replacement = path.join(fixture.selected, ".replacement", "skills");
      fs.renameSync(container, original);
      fs.mkdirSync(replacement, { recursive: true });
      fs.symlinkSync("../.replacement/skills", container);
      fs.renameSync(path.join(original, "review"), path.join(replacement, "review"));
      const replacementIdentity = fs.statSync(replacement, { bigint: true });
      await execute(fixture, ["skills", "uninstall", "review"]);
      expect(fs.readdirSync(replacement)).toEqual([]);
      const remainingIdentity = fs.statSync(replacement, { bigint: true });
      expect(remainingIdentity.ino).toBe(replacementIdentity.ino);
      expect(remainingIdentity.dev).toBe(replacementIdentity.dev);
      expect(fs.readlinkSync(container)).toBe("../.replacement/skills");
      expect(snapshotTree(source)).toEqual(sourceBefore);
    } finally {
      fixture.cleanup();
    }
  });

  it("restores the complete tree after precisely withdrawing a newly introduced Pack graph", async () => {
    const fixture = makeDirectoryFixture();
    try {
      write(path.join(fixture.selected, "axm.json"), settings("claude-code"));
      writeLocalSkillPackage(fixture.selected, { name: "review" });
      writeLocalSkillPackage(fixture.selected, { name: "docs" });
      const source = path.join(fixture.selected, "vendor");
      write(
        path.join(source, "workflow", "pack.json"),
        JSON.stringify({
          owner: "@acme",
          type: "pack",
          name: "workflow",
          version: "1.0.0",
          dependencies: { "@acme/skills/review": "*", "@acme/skills/docs": "*" },
        }),
      );
      const before = snapshotTree(fixture.selected);
      await execute(fixture, ["install", source, "--pack", "workflow"]);
      expect(
        fs.readFileSync(
          path.join(fixture.selected, ".claude", "skills", "review", "SKILL.md"),
          "utf8",
        ),
      ).toContain("review");
      const installedLock = fs.readFileSync(path.join(fixture.selected, "axm.lock"), "utf8");
      const removal = await execute(fixture, ["packs", "uninstall", "workflow"]);
      expect(
        snapshotTree(fixture.selected),
        `Installed lock:\n${installedLock}\nRemoval:\n${removal.stdout}`,
      ).toEqual(before);
    } finally {
      fixture.cleanup();
    }
  });

  for (const kind of ["rule", "hook"] as const) {
    it(`restores authored native bytes after precisely withdrawing a new ${kind}`, async () => {
      const fixture = makeDirectoryFixture();
      try {
        write(
          path.join(fixture.selected, "axm.json"),
          '{"owner":"@acme","agents":["claude-code"],"instructionFiles":{}}\r\n',
        );
        write(
          path.join(fixture.selected, "AGENTS.md"),
          "# Authored instructions\r\n\r\nKeep this exact text.",
        );
        if (kind === "rule") fs.symlinkSync("AGENTS.md", path.join(fixture.selected, "CLAUDE.md"));
        write(
          path.join(fixture.selected, ".claude", "settings.json"),
          '{\r\n  "keep": true, "hooks": {}\r\n}\r\n',
        );
        const source = path.join(fixture.selected, "vendor", "context");
        write(
          path.join(source, `${kind}.json`),
          JSON.stringify({
            owner: "@acme",
            type: kind,
            name: "context",
            version: "1.0.0",
            ...(kind === "hook"
              ? {
                  bindings: {
                    start: { event: "native", effects: [], coverage: "matched", onFailure: "host" },
                  },
                  implementations: [
                    {
                      id: "claude",
                      protocol: "claude-code",
                      bindings: [
                        {
                          id: "start",
                          event: "SessionStart",
                          handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
                        },
                      ],
                    },
                  ],
                }
              : {}),
          }),
        );
        if (kind === "rule") write(path.join(source, "src", "RULE.md"), "Preserve context.\n");
        if (kind === "hook")
          write(path.join(source, "src", "hook.sh"), "#!/usr/bin/env bash\nexit 0\n");
        const before = snapshotTree(fixture.selected);
        await execute(fixture, [
          "install",
          source,
          `--${kind}`,
          "context",
          ...(kind === "hook" ? ["--accept-execution-changes"] : []),
        ]);
        const nativePath =
          kind === "hook"
            ? path.join(fixture.selected, ".claude", "settings.json")
            : path.join(fixture.selected, "AGENTS.md");
        expect(fs.readFileSync(nativePath, "utf8")).toContain("context");
        await execute(fixture, [`${kind}s`, "uninstall", "context"]);
        if (kind === "hook") {
          expect(JSON.parse(fs.readFileSync(nativePath, "utf8"))).toMatchObject({ keep: true });
          expect(fs.readFileSync(nativePath, "utf8")).not.toContain("src/hook.sh");
          const expected = {
            ...before,
            ".claude/settings.json": snapshotTree(fixture.selected)[".claude/settings.json"],
          };
          expect(snapshotTree(fixture.selected)).toEqual(expected);
        } else expect(snapshotTree(fixture.selected)).toEqual(before);
      } finally {
        fixture.cleanup();
      }
    });
  }

  const cases = [
    {
      label: "JSON CRLF alias",
      sourceKind: "inline",
      agent: "claude-code",
      relative: ".mcp.json",
      scope: "project",
      before: '{\r\n  "keep": true, "mcpServers": {}\r\n}\r\n',
      alias: true,
    },
    {
      label: "YAML anchors",
      sourceKind: "local",
      agent: "hermes",
      relative: ".hermes/config.yaml",
      scope: "user",
      before:
        "# Authored comment\r\nlabels: &labels [one, two]\r\ncopy: *labels\r\nmcp_servers: {}\r\n",
      alias: false,
    },
  ] as const;
  for (const row of cases)
    it(`preserves ${row.label} containers after explicit ${row.sourceKind} MCP cleanup`, async () => {
      const fixture = makeDirectoryFixture();
      try {
        const workspace =
          row.scope === "project" ? fixture.selected : path.join(fixture.home, ".axm", "workspace");
        const nativeRoot = row.scope === "project" ? fixture.selected : fixture.home;
        write(path.join(workspace, "axm.json"), settings(row.agent));
        const target = path.join(nativeRoot, row.relative);
        if (row.alias) {
          write(path.join(nativeRoot, ".native", "shared.json"), row.before);
          fs.symlinkSync(".native/shared.json", target);
        } else write(target, row.before);
        const source = path.join(workspace, "vendor", "context");
        if (row.sourceKind === "local")
          write(
            path.join(source, "mcp.json"),
            JSON.stringify({
              owner: "@acme",
              type: "mcp-server",
              name: "context",
              version: "1.0.0",
              server: {
                name: "io.example/context",
                description: "Context fixture",
                version: "1.0.0",
                packages: [
                  {
                    registryType: "npm",
                    identifier: "@example/context",
                    version: "1.0.0",
                    transport: { type: "stdio" },
                  },
                ],
              },
            }),
          );
        await execute(
          fixture,
          row.sourceKind === "inline"
            ? [
                "mcps",
                "add",
                "context",
                "--command",
                "node",
                "--arg",
                "context.js",
                "--scope",
                row.scope,
              ]
            : [
                "install",
                source,
                "--mcp-server",
                "context",
                "--scope",
                row.scope,
                "--accept-execution-changes",
              ],
        );
        expect(fs.readFileSync(target, "utf8")).toContain("context");
        await execute(fixture, ["mcps", "uninstall", "context", "--scope", row.scope]);
        const remaining = fs.readFileSync(target, "utf8");
        expect(fs.statSync(target).isFile()).toBe(true);
        expect(remaining).not.toContain("context");
        if (row.before.includes("Authored comment"))
          expect(remaining).toContain("Authored comment");
        if (row.before.includes("keep")) expect(remaining).toContain("keep");
        if (row.before.includes("&labels")) expect(remaining).toContain("&labels");
        if (row.alias) expect(fs.readlinkSync(target)).toBe(".native/shared.json");
        expect(
          JSON.parse(fs.readFileSync(path.join(workspace, "axm.json"), "utf8")),
        ).not.toHaveProperty("mcpServers.context");
      } finally {
        fixture.cleanup();
      }
    });
});
