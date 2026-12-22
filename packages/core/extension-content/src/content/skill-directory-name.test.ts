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
    undefined,
    "",
    ".",
    "..",
    "../outside",
    "a\\b",
    "C:review",
    "review.",
    "review ",
    "NUL",
    "con.txt",
    "x\u0000y",
    "x".repeat(256),
  ])("falls back for an unusable declaration %s", (name) =>
    expect(skillDirectoryName(name, "review-package")).toBe("review-package"),
  );

  it.each(["# Plain instructions\n", "---\nname: [unfinished\n---\n"])(
    "uses extension identity for missing descriptive metadata",
    (content) =>
      expect(skillDirectoryName(extractSkillMetadata(content).name, "review-package")).toBe(
        "review-package",
      ),
  );
});
