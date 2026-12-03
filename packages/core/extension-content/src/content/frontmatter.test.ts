/**
 * Unit tests for frontmatter parsing utilities.
 */

import { describe, expect, it } from "@effect/vitest";
import { parseFrontmatterSync } from "./frontmatter.js";

describe("parseFrontmatterSync", () => {
  it("preserves delimiter-like text inside opaque YAML values", () => {
    const result = parseFrontmatterSync(
      '---\ndescription: "before---after"\nprompt: |\n  ---\n  Native instructions\n---\nBody.',
    );
    expect(result.frontmatter).toEqual({
      description: "before---after",
      prompt: "---\nNative instructions\n",
    });
    expect(result.body).toBe("Body.");
  });
});
