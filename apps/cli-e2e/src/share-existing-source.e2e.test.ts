import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { makeEnvironmentProcessFixture } from "./test-support/environment-process-fixture.js";

describe("Sharing an existing source", () => {
  it("shares an uninitialized repository without creating workspace state", async () => {
    const fixture = makeEnvironmentProcessFixture();
    try {
      const source = fixture.selected;
      const skill = path.join(source, ".agents/skills/review");
      const payload = "---\r\nname: Review Display\r\ncustom: unchanged\r\n---\r\n# Review\r\n";
      fs.mkdirSync(skill, { recursive: true });
      fs.writeFileSync(path.join(skill, "SKILL.md"), payload);
      for (const args of [
        ["init", "--quiet", "--initial-branch=main"],
        ["config", "user.name", "Fixture"],
        ["config", "user.email", "fixture@example.test"],
        ["add", "."],
        ["commit", "--quiet", "-m", "fixture"],
        ["remote", "add", "origin", pathToFileURL(source).href],
      ])
        execFileSync("git", args, { cwd: source, stdio: "ignore" });
      const result = await fixture.run(["-C", source, "share", "--json", "--non-interactive"]);
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
      const output: unknown = JSON.parse(result.stdout);
      expect(output).toMatchObject({
        ok: true,
        result: {
          command: "share",
          availability: "available",
          extensions: [{ type: "skill", selector: ".agents/skills/review" }],
          installCommand: `axm install --skill .agents/skills/review ${pathToFileURL(source).href}`,
        },
      });
      for (const root of [
        source,
        fixture.invoking,
        path.join(fixture.applicationHome, ".axm/workspace"),
      ]) {
        expect(fs.existsSync(path.join(root, "axm.json"))).toBe(false);
        expect(fs.existsSync(path.join(root, "axm.lock"))).toBe(false);
      }
    } finally {
      fixture.cleanup();
    }
  });
});

it("shares the selected ecosystem's metadata pinned to the tag at HEAD", async () => {
  const fixture = makeEnvironmentProcessFixture();
  try {
    const root = fixture.invoking;
    const pkg = path.join(root, "skills/review");
    const url = pathToFileURL(root).href;
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(
      path.join(pkg, "skill.json"),
      JSON.stringify({ owner: "@acme", name: "review", type: "skill", version: "1.0.0" }),
    );
    fixture.writeProjectSettings({ owner: "@acme", skills: { review: "workspace" }, agents: [] });
    for (const args of [
      ["init", "--quiet", "--initial-branch=main"],
      ["config", "user.name", "Fixture"],
      ["config", "user.email", "test@example.invalid"],
      ["add", "."],
      ["commit", "--quiet", "-m", "fixture"],
      ["tag", "v1.2.3"],
      ["remote", "add", "origin", url],
    ]) {
      execFileSync("git", args, { cwd: root, stdio: "ignore" });
    }
    for (const [ecosystem, location] of [
      ["npm", "package.json"],
      ["jsr", "deno.json"],
    ] as const) {
      const output = await fixture.run([
        "share",
        "--ecosystem",
        ecosystem,
        "--json",
        "--non-interactive",
      ]);
      expect(output.exitCode, output.stdout + output.stderr).toBe(0);
      const metadata = JSON.parse(output.stdout).result.packageMetadata;
      expect(metadata).toMatchObject({ ecosystem, location, tag: "v1.2.3" });
      expect(JSON.parse(metadata.content)).toEqual({
        agentExtensions: [
          { ref: "@acme/skills/review", source: { type: "git", url, revision: "v1.2.3" } },
        ],
      });
      expect(fs.existsSync(path.join(root, location))).toBe(false);
    }
    expect(execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" })).toBe(
      "",
    );
  } finally {
    fixture.cleanup();
  }
});
