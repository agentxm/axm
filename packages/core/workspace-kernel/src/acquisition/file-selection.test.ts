import { describe, expect, it } from "@effect/vitest";
import { resolveFileSelection, type FileSelectionInput } from "./index.js";

const selection = (input: Partial<FileSelectionInput> = {}) =>
  resolveFileSelection({
    packageDirectory: "",
    gitignore: [],
    manifest: "skill.json",
    ...input,
  });

describe("distribution file selection", () => {
  it("uses case-sensitive, base-anchored patterns and directory kinds", () => {
    const policy = selection({ exclude: ["/README.md", "docs/"] });
    for (const path of ["README.md", "docs/note"])
      expect(policy.evaluate({ path, kind: "file" }).included, path).toBe(false);
    for (const path of ["readme.md", "nested/README.md", "docs"])
      expect(policy.evaluate({ path, kind: "file" }).included, path).toBe(true);
    expect(policy.evaluate({ path: "docs", kind: "symlink" }).included).toBe(true);
    expect(policy.evaluate({ path: "docs", kind: "directory" }).included).toBe(false);
  });

  it("cannot re-include a child of an excluded directory", () => {
    expect(
      selection({ exclude: ["docs/", "!docs/README.md"] }).evaluate({
        path: "docs/README.md",
        kind: "file",
      }).included,
    ).toBe(false);
  });

  it("keeps a package excluded when a repository ancestor is excluded", () => {
    const policy = selection({
      packageDirectory: "skills/review",
      gitignore: [
        {
          pattern: "skills/",
          baseDirectory: "",
          origin: { kind: "gitignore", file: ".gitignore", line: 1 },
        },
        {
          pattern: "!keep.log",
          baseDirectory: "skills/review",
          origin: { kind: "gitignore", file: "skills/review/.gitignore", line: 1 },
        },
      ],
    });
    expect(policy.evaluate({ path: "keep.log", kind: "file" }).included).toBe(false);
  });
});
