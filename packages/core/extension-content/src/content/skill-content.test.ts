/**
 * Unit tests for parseSkillMd.
 *
 * Tests SKILL.md frontmatter parsing for skill discovery.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { parseSkillMd } from "./skill-content.js";

describe("parseSkillMd", () => {
  it("returns Some metadata when frontmatter has metadata field", () => {
    const content = [
      "---",
      "name: my-skill",
      "description: A useful skill",
      "metadata:",
      '  internal: "true"',
      "  category: testing",
      "---",
      "",
      "# My Skill",
    ].join("\n");

    const result = parseSkillMd(content);

    expect(Option.isSome(result)).toBe(true);
    const skill = Option.getOrThrow(result);
    expect(skill.name).toBe("my-skill");
    expect(skill.description).toBe("A useful skill");
    expect(Option.getOrThrow(skill.metadata)).toEqual({ internal: "true", category: "testing" });
  });

  it("returns None when description is missing", () => {
    const content = ["---", "name: my-skill", "---", "", "# My Skill"].join("\n");

    expect(Option.isNone(parseSkillMd(content))).toBe(true);
  });

  it("rejects non-standard top-level fields", () => {
    const result = parseSkillMd(
      ["---", "name: my-skill", "description: A useful skill", "invocable: true", "---"].join("\n"),
    );
    expect(Option.isNone(result)).toBe(true);
  });

  it("accepts the complete pinned standard frontmatter shape", () => {
    const result = parseSkillMd(
      [
        "---",
        "name: my-skill",
        "description: A useful skill",
        "license: Apache-2.0",
        "compatibility: Requires git",
        "metadata:",
        '  version: "1"',
        "allowed-tools: Bash(git:*) Read",
        "---",
      ].join("\n"),
    );
    expect(Option.isSome(result)).toBe(true);
  });

  it("rejects a name that does not match the NFKC-normalized directory name", () => {
    const result = parseSkillMd(
      "---\nname: café-review\ndescription: Review content.\n---\n",
      "other-skill",
    );
    expect(Option.isNone(result)).toBe(true);
  });
});
