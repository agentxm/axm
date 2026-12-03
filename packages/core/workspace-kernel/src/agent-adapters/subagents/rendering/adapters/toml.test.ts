import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { renderToml } from "./toml.js";
import type { SubagentRenderInput } from "../types.js";

const baseInput: SubagentRenderInput = {
  agentId: "codex",
  name: "code-reviewer",
  body: "You are a code reviewer.",
  frontmatter: {
    name: "code-reviewer",
    description: "Reviews code changes",
  },
};

describe("renderToml", () => {
  it("keeps frontmatter keys and a multiline body with backslashes and quote runs exact", () => {
    const body = 'Match `\\d+` in C:\\work\nQuote """ verbatim';
    const result = renderToml({
      ...baseInput,
      body,
      frontmatter: { ...baseInput.frontmatter, sandbox_mode: "read-only" },
    });
    expect(result._tag).toBe("Rendered");
    if (result._tag !== "Rendered") return;
    const content = result.outputs[0]?.content ?? "";
    expect(parse(content)).toMatchObject({
      name: "code-reviewer",
      description: "Reviews code changes",
      sandbox_mode: "read-only",
      developer_instructions: body,
    });
  });
});
