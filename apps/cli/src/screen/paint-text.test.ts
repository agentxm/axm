import { describe, expect, it } from "vitest";

import type { Doc } from "./doc.js";
import { paintText, type PaintStyle } from "./paint-text.js";

const plain = (doc: Doc, width: PaintStyle["width"]) => paintText(doc, { width, colors: false });

describe("paintText", () => {
  describe("vertical spacing", () => {
    it("sets sibling sections apart and keeps each group's lines together", () => {
      const groups: Doc = [
        {
          _tag: "section",
          title: "USAGE",
          children: [{ _tag: "paragraph", text: "axm install <source>" }],
        },
        {
          _tag: "section",
          title: "EXAMPLES",
          children: [
            {
              _tag: "section",
              children: [
                { _tag: "paragraph", tone: "dim", text: "# Install a skill" },
                { _tag: "paragraph", text: "axm install @acme/skills/review" },
              ],
            },
            {
              _tag: "section",
              children: [{ _tag: "paragraph", text: "axm install --all github:acme/x" }],
            },
          ],
        },
      ];
      expect(plain(groups, 80)).toEqual([
        "USAGE",
        "     axm install <source>",
        "",
        "EXAMPLES",
        "     # Install a skill",
        "     axm install @acme/skills/review",
        "",
        "     axm install --all github:acme/x",
      ]);
    });

    it("sets an inset value apart from its prose and the guidance's Next apart too", () => {
      const guidance: Doc = [
        { _tag: "paragraph", text: "Open this link:" },
        { _tag: "paragraph", inset: true, text: "https://agentxm.ai/device" },
        { _tag: "paragraph", text: "Check the code." },
        { _tag: "next", actions: [{ description: "Resume", cmd: "axm login" }] },
      ];
      expect(plain(guidance, 80)).toEqual([
        "Open this link:",
        "",
        "     https://agentxm.ai/device",
        "",
        "Check the code.",
        "",
        "Next",
        "     axm login   Resume",
      ]);
    });

    it("sets apart whatever a view puts after Next", () => {
      const trailing: Doc = [
        { _tag: "next", actions: [{ description: "Inspect", cmd: "axm list" }] },
        { _tag: "summary", parts: [{ text: "1 changed" }] },
      ];
      expect(plain(trailing, 80)).toEqual(["Next", "     axm list   Inspect", "", "1 changed"]);
    });

    it("sets a titled section apart in a result but keeps an untitled one with its prose", () => {
      const result: Doc = [
        {
          _tag: "table",
          columns: [{ header: "Name" }],
          rows: [{ cells: ["alpha"] }],
        },
        { _tag: "summary", parts: [{ text: "1 member" }] },
        {
          _tag: "section",
          title: "Details",
          children: [{ _tag: "paragraph", text: "Published 12 Sep" }],
        },
        { _tag: "paragraph", text: "Signed by @acme" },
        { _tag: "section", children: [{ _tag: "paragraph", text: "Key 4F2A" }] },
      ];
      expect(plain(result, 80)).toEqual([
        "     Name",
        "     alpha",
        "",
        "1 member",
        "",
        "Details",
        "     Published 12 Sep",
        "Signed by @acme",
        "Key 4F2A",
      ]);
    });

    it("keeps an empty state's prose and Next together", () => {
      const empty: Doc = [
        { _tag: "paragraph", text: "No extensions installed in this project." },
        { _tag: "next", actions: [{ description: "Find extensions", cmd: "axm discover" }] },
      ];
      expect(plain(empty, 80)).toEqual([
        "No extensions installed in this project.",
        "Next",
        "     axm discover   Find extensions",
      ]);
    });
  });

  it("gives a next command a line of its own rather than cut it", () => {
    const command = "axm install @acme-enterprise/skills/soc2-evidence-review --yes";
    const doc: Doc = [
      {
        _tag: "next",
        actions: [{ description: "Install the reviewed extension", cmd: command }],
      },
    ];
    expect(plain(doc, 60).map((line) => line.trim())).toContain(command);
  });
});
