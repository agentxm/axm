import { execFileSync } from "node:child_process";
import { withoutLocalGitEnvironment } from "@agentxm/client-e2e-utils";
import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeWorkspaceState } from "./test-support/protected-state.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/instructions/enable/records-choice-and-reconciles-aliases",
    "cli/instructions/enable/preview-is-pure",
  ],
  boundary: "process",
  rationale:
    "The installed parser selects an authored file and gitignore policy, and the disk witness compares the requested source, aliases, settings and ignore region before and after preview and apply.",
});

for (const ignore of [true, false]) {
  const flag = ignore ? "--gitignore" : "--no-gitignore";
  it(`instructions enable records the selected source file and ${flag} policy`, async () => {
    const f = makeDirectoryFixture();
    try {
      execFileSync("git", ["init", "--quiet"], {
        cwd: f.selected,
        env: withoutLocalGitEnvironment(process.env),
      });
      writeWorkspaceState(f.selected, { owner: "@acme", agents: ["claude-code"] });
      const source = path.join(f.selected, "GUIDE.md");
      fs.writeFileSync(source, "# Team guide\n");
      const ignored = path.join(f.selected, ".gitignore");
      fs.writeFileSync(ignored, "dist/\n");
      const run = (...extra: string[]) =>
        f.run([
          "-C",
          f.selected,
          "instructions",
          "enable",
          "--file",
          "GUIDE.md",
          flag,
          ...extra,
          "--non-interactive",
          "--json",
        ]);
      const before = snapshotTree(f.selected);
      const preview = await run("--preview");
      expect(preview.exitCode, preview.stdout + preview.stderr).toBe(0);
      expect(snapshotTree(f.selected)).toEqual(before);
      const applied = await run();
      expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
      expect(JSON.parse(fs.readFileSync(path.join(f.selected, "axm.json"), "utf8"))).toMatchObject({
        instructionFiles: { fileName: "GUIDE.md", gitignoreAliases: ignore },
      });
      expect(fs.readFileSync(source, "utf8")).toBe("# Team guide\n");
      expect(fs.realpathSync(path.join(f.selected, "CLAUDE.md"))).toBe(fs.realpathSync(source));
      const contents = fs.readFileSync(ignored, "utf8");
      expect(contents).toContain("dist/");
      expect(contents.split(/\r?\n/).includes("/CLAUDE.md")).toBe(ignore);
    } finally {
      f.cleanup();
    }
  });
}
