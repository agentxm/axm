import { describe, expect, it } from "@effect/vitest";

import { extractSkillMetadata, skillDirectoryName } from "../index.js";

describe("Skill directory identity", () => {
  it.each(["con", "lpt9"])("makes reserved extension name fallback %s portable", (name) => {
    expect(skillDirectoryName(undefined, name)).toBe(`skill-${name}`);
    expect(skillDirectoryName(name, name)).toBe(`skill-${name}`);
  });

  it.each(["Review", "café-review", "review.v2"])(
    "preserves the usable declaration %s despite a different extension name",
    (name) => {
      const content = `---\nname: ${name}\nvendor: { enabled: true }\n---\n# Instructions\n`;
      expect(skillDirectoryName(extractSkillMetadata(content).name, "review-package")).toBe(name);
    },
  );

  it.each([
    { label: "255 ASCII bytes", name: "x".repeat(255) },
    { label: "255 UTF-8 bytes", name: "é".repeat(127) + "x" },
  ])("accepts a single component of $label", ({ name }) => {
    expect(skillDirectoryName(name, "review-package")).toBe(name);
  });

  it.each([
    { label: "missing name", name: undefined },
    { label: "empty name", name: "" },
    { label: "current directory", name: "." },
    { label: "parent directory", name: ".." },
    { label: "path traversal", name: "../outside" },
    { label: "Windows separator", name: "a\\b" },
    { label: "drive prefix", name: "C:review" },
    { label: "trailing period", name: "review." },
    { label: "leading space", name: " review" },
    { label: "trailing space", name: "review " },
    { label: "reserved device", name: "NUL" },
    { label: "reserved device with suffix", name: "con.txt" },
    { label: "embedded NUL", name: "x\u0000y" },
    { label: "embedded DEL", name: "x\u007fy" },
    { label: "256 ASCII bytes", name: "x".repeat(256) },
    { label: "256 UTF-8 bytes", name: "é".repeat(128) },
  ])("falls back to package identity for $label", ({ name }) => {
    expect(skillDirectoryName(name, "review-package")).toBe("review-package");
  });

  it.each([
    { label: "no frontmatter", content: "# Plain instructions\n" },
    { label: "malformed YAML", content: "---\nname: [unfinished\n---\n" },
  ])("uses extension identity for instructions with $label", ({ content }) => {
    expect(skillDirectoryName(extractSkillMetadata(content).name, "review-package")).toBe(
      "review-package",
    );
  });
});
