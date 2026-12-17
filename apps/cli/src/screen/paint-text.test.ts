import * as textFormat from "./paint-text.js";
import { describe, expect, it } from "vitest";

import { asciiGlyphs, unicodeGlyphs } from "./glyphs.js";
import type { Lines } from "./doc.js";
import { paintText, type PaintStyle } from "./paint-text.js";

const plain = (doc: Lines, width: PaintStyle["width"]) => paintText(doc, { width, colors: false });

describe("paintText", () => {
  it.each([
    { arrows: "^v", glyphs: asciiGlyphs },
    { arrows: "↑↓", glyphs: unicodeGlyphs },
  ])("keeps each keyboard hint together on a narrow terminal ($arrows)", ({ arrows, glyphs }) => {
    const lines = paintText([textFormat.multiSelectHelp(arrows)], {
      width: 28,
      colors: false,
      glyphs,
    });
    expect(lines).toEqual([
      `${arrows} Move${glyphs.keySeparator}Space Toggle${glyphs.keySeparator.trimEnd()}`,
      `Enter Continue${glyphs.keySeparator}Esc Cancel`,
    ]);
  });

  describe("vertical spacing", () => {
    it("sets sibling sections apart and keeps each group's lines together", () => {
      const groups: Lines = [
        textFormat.section({
          title: "USAGE",
          children: [textFormat.paragraph({ text: "axm install <source>" })],
        }),
        textFormat.section({
          title: "EXAMPLES",
          children: [
            textFormat.section({
              children: [
                textFormat.paragraph({ tone: "dim", text: "# Install a skill" }),
                textFormat.paragraph({ text: "axm install @acme/skills/review" }),
              ],
            }),
            textFormat.blank,
            textFormat.section({
              children: [textFormat.paragraph({ text: "axm install --all github:acme/x" })],
            }),
          ],
        }),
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
      const guidance: Lines = [
        textFormat.paragraph({ text: "Open this link:" }),
        textFormat.paragraph({ inset: "block", text: "https://agentxm.ai/device" }),
        textFormat.paragraph({ text: "Check the code." }),
        textFormat.next({ actions: [{ description: "Resume", cmd: "axm login" }] }),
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
      const trailing: Lines = [
        textFormat.next({ actions: [{ description: "Inspect", cmd: "axm list" }] }),
        textFormat.summary({ parts: [{ text: "1 changed" }] }),
      ];
      expect(plain(trailing, 80)).toEqual(["Next", "     axm list   Inspect", "", "1 changed"]);
    });

    it("sets a titled section apart in a result but keeps an untitled one with its prose", () => {
      const result: Lines = [
        textFormat.table({
          columns: [{ header: "Name" }],
          rows: [{ cells: ["alpha"] }],
        }),
        textFormat.summary({ parts: [{ text: "1 member" }] }),
        textFormat.section({
          title: "Details",
          children: [textFormat.paragraph({ text: "Published 12 Sep" })],
        }),
        textFormat.paragraph({ text: "Signed by @acme" }),
        textFormat.section({ children: [textFormat.paragraph({ text: "Key 4F2A" })] }),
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

    it("separates guidance from an empty result", () => {
      const empty: Lines = [
        textFormat.paragraph({ text: "No extensions installed in this project." }),
        textFormat.next({ actions: [{ description: "Find extensions", cmd: "axm discover" }] }),
      ];
      expect(plain(empty, 80)).toEqual([
        "No extensions installed in this project.",
        "",
        "Next",
        "     axm discover   Find extensions",
      ]);
    });
  });

  it("gives a next command a line of its own rather than cut it", () => {
    const command = "axm install @acme-enterprise/skills/soc2-evidence-review --yes";
    const doc: Lines = [
      textFormat.next({
        actions: [{ description: "Install the reviewed extension", cmd: command }],
      }),
    ];
    expect(plain(doc, 60).map((line) => line.trim())).toContain(command);
  });
});
