import { describe, expect, it } from "@effect/vitest";

import { extractSkillMetadata, validateSkillFrontmatter } from "../index.js";

describe("External skill metadata", () => {
  it("preserves vendor fields, display names and structured metadata", () => {
    const content = [
      "---",
      "name: Poteto Mode",
      "description: Review --- including release notes",
      "disable-model-invocation: true",
      "argument-hint: '[topic]'",
      "hidden: true",
      "metadata:",
      "  revision: 3",
      "  tags: [review, release]",
      "---",
      "# Run the upstream instructions unchanged.",
    ].join("\n");
    const before = content;
    const extracted = extractSkillMetadata(content);
    expect(extracted).toEqual({
      name: "Poteto Mode",
      description: "Review --- including release notes",
      metadata: { revision: 3, tags: ["review", "release"] },
      frontmatter: {
        name: "Poteto Mode",
        description: "Review --- including release notes",
        "disable-model-invocation": true,
        "argument-hint": "[topic]",
        hidden: true,
        metadata: { revision: 3, tags: ["review", "release"] },
      },
    });
    expect(content).toBe(before);
    expect(validateSkillFrontmatter(extracted.frontmatter, "poteto-mode").valid).toBe(false);
  });

  it.each([
    ["no frontmatter", "# An upstream skill", {}],
    ["missing description", "---\nname: Display Name\n---\n", { name: "Display Name" }],
    ["missing name", "---\ndescription: Use this skill\n---\n", { description: "Use this skill" }],
    ["malformed YAML", "---\nname: [broken\n---\n", {}],
    ["byte order mark", "\uFEFF---\nname: Display Name\n---\n", { name: "Display Name" }],
  ])("extracts whatever is available with %s", (_condition, content, expected) => {
    expect(extractSkillMetadata(content)).toMatchObject(expected);
  });

  it("does not normalize declared names or enforce authoring length limits", () => {
    const name = "Cafe\u0301 Review";
    const description = "Long description. ".repeat(200);
    expect(
      extractSkillMetadata(`---\nname: ${name}\ndescription: ${description}\n---\n`),
    ).toMatchObject({
      name,
      description: description.trimEnd(),
    });
  });
});
