import { defineSpecification } from "@agentxm/specification-metadata";
import { assert, describe, expect, it } from "vitest";
import { displayWidth, extensionHeading, extensionName, paintText } from "./index.js";
import { headline, paragraph } from "./paint-text.js";
import { stripTerminalFormatting } from "./width.js";

export const specification = defineSpecification({
  requirement: "cli/extension-identities-stay-readable",
  title: "Extension headings keep distinct identities and legible labels",
  statement:
    "AXM shall retain explicit text labels for the seven extension types, use distinct heading icons and colors in expressive output, mark the type within mixed operation and publication identifiers without repeating icons per row, keep terminal inks at 4.5:1 contrast or higher on their reference backgrounds and give warnings and errors precedence over decorative styling.",
  class: "human-factors",
  role: "experience",
  goals: ["extension-adoption", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale: "The renderer emits terminal text and color values without a device.",
  methods: ["example"],
  derivedFrom: ["cli/terminal-decoration-follows-the-destination"],
  supersedes: [],
  assumptions: ["The dark and light reference backgrounds are #161616 and #ffffff."],
  openQuestions: [],
});

const labels = [
  ["skill", "⚡"],
  ["subagent", "🤖"],
  ["knowledge", "📚"],
  ["mcp-server", "🔌"],
  ["rule", "📏"],
  ["hook", "🪝"],
  ["pack", "📦"],
] as const;

const linear = (byte: number) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

describe("Extension identities", () => {
  it.each(["dark", "light"] as const)("keeps seven distinct inks on %s terminals", (palette) => {
    const style = { width: 40, colors: true, emoji: true, palette };
    const background = palette === "dark" ? linear(22) : linear(255);
    const headings = paintText(
      labels.map(([type]) => paragraph({ text: [extensionHeading(type, type)] })),
      style,
    );
    expect(headings.map(stripTerminalFormatting)).toEqual(
      labels.map(([type, icon]) => `${icon} ${type}`),
    );
    for (const [, icon] of labels) expect(displayWidth(icon)).toBe(2);
    const rgb = (line: string) => /38;2;(\d+;\d+;\d+)m/u.exec(line)?.[1];
    const inks = headings.map(rgb);
    expect(new Set(inks).size).toBe(7);
    const roles = paintText(
      [
        ...(["ok", "warn", "error", "info", "dim"] as const).map((tone) =>
          paragraph({ tone, text: "status" }),
        ),
        paragraph({ text: [{ kind: "command", text: "axm list" }] }),
        paragraph({ text: [{ kind: "url", text: "https://axm.sh" }] }),
      ],
      style,
    );
    expect(new Set(roles.slice(-2).map(rgb)).size).toBe(1);
    for (const ink of [...inks, ...roles.map(rgb)]) {
      assert.isDefined(ink);
      const [r, g, b] = ink.split(";").map((value) => linear(Number(value)));
      assert.isDefined(r);
      assert.isDefined(g);
      assert.isDefined(b);
      const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
      const contrast =
        (Math.max(luminance, background) + 0.05) / (Math.min(luminance, background) + 0.05);
      expect(contrast, ink).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("marks a mixed ledger's route without repeating the heading or changing the identifier", () => {
    const ref = "@acme/packs/launch";
    const line = paintText([paragraph({ text: extensionName(ref, "auto") })], {
      width: 40,
      colors: true,
      emoji: true,
    }).join("");
    expect(stripTerminalFormatting(line)).toBe(ref);
    expect(line).toContain("\u001b[95mpacks\u001b[0m");
  });

  it("keeps the warning visible even for a normally green skill", () => {
    const [line] = paintText(
      [headline({ tone: "warn", text: [extensionHeading("skill", "Skills")] })],
      { width: 40, colors: true, emoji: true },
    );
    assert.isDefined(line);
    expect(stripTerminalFormatting(line).trim()).toBe("▲   Skills");
    expect(line).toContain("\u001b[33mSkills");
  });

  it("keeps each icon with its label and preserves whole graphemes under pressure", () => {
    const lines = paintText(
      [
        paragraph({ text: [{ text: "Inspect the next " }, extensionHeading("skill", "Skills")] }),
        paragraph({ text: "a".repeat(19) + "👩‍💻b" }),
      ],
      { width: 20, colors: true, emoji: true },
    ).map(stripTerminalFormatting);
    expect(lines).toEqual(["Inspect the next", "⚡ Skills", "a".repeat(19), "👩‍💻b"]);
    expect(lines.map(displayWidth)).toEqual([16, 9, 19, 3]);
  });
});
