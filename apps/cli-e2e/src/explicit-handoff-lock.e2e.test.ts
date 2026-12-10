import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";

it("hands off only the entry from the explicitly selected external lock", async () => {
  const world = makeDirectoryFixture();
  try {
    const selected = path.join(world.invoking, "manager/entries.json");
    const other = path.join(world.invoking, "skills-lock.json");
    const installed = path.join(world.invoking, ".agents/skills/review");
    const source = path.join(world.invoking, "manager/upstream/review");
    const content = "---\nname: review\ndescription: An upstream skill\n---\n# Review\n";
    for (const dir of [installed, source]) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "SKILL.md"), content);
    }
    const remainder = { sourceType: "local", source: "./other" };
    const original = JSON.stringify({
      version: 1,
      skills: { review: { sourceType: "local", source: "./upstream/review" }, other: remainder },
    });
    fs.writeFileSync(selected, original);
    const untouched = JSON.stringify({ version: 1, skills: { defaultOnly: remainder } });
    fs.writeFileSync(other, untouched);
    fs.writeFileSync(
      path.join(world.invoking, "axm.json"),
      JSON.stringify({ agents: ["claude-code"] }),
    );
    const argv = [
      "skills",
      "handoff",
      "--skill",
      "review",
      "--lock",
      selected,
      "--non-interactive",
      "--json",
    ];
    const preview = await world.run([...argv, "--preview"]);
    expect(preview.exitCode, preview.stdout + preview.stderr).toBe(0);
    expect(fs.readFileSync(selected, "utf8")).toBe(original);
    const applied = await world.run(argv);
    expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
    expect(JSON.parse(fs.readFileSync(selected, "utf8"))).toEqual({
      version: 1,
      skills: { other: remainder },
    });
    expect(fs.readFileSync(other, "utf8")).toBe(untouched);
    expect(fs.readFileSync(path.join(source, "SKILL.md"), "utf8")).toBe(content);
    expect(
      fs.readFileSync(path.join(world.invoking, ".claude/skills/review/SKILL.md"), "utf8"),
    ).toBe(content);
  } finally {
    world.cleanup();
  }
});
