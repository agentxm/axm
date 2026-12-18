import { Prompt } from "effect/cli";
import * as Option from "effect/Option";
import { expect, it } from "vitest";

import { displayWidth, paintText } from "../screen/index.js";
import { stripTerminalFormatting } from "../screen/width.js";
import { extensionSelection } from "./extension-selection-interaction-live.js";

it("identifies each offered type once before a mixed install selection", () => {
  const details = { description: Option.none(), group: Option.none(), brings: [] };
  const { summary } = extensionSelection(
    [
      { ...details, type: "pack", name: "kit" },
      { ...details, type: "skill", name: "review" },
      { ...details, type: "rule", name: "style" },
      { ...details, type: "skill", name: "lint" },
    ],
    { columns: 40, rows: 16 },
    Prompt.makeTheme({ colors: true }),
  );
  const rows = paintText(summary, { width: 40, colors: true, emoji: true });
  for (const row of rows) expect(displayWidth(row)).toBeLessThanOrEqual(40);
  expect(stripTerminalFormatting(rows.join(" ")).replace(/\s+/gu, " ").trim()).toBe(
    "✔ Found 📦 1 pack, ⚡ 2 skills, 📏 1 rule",
  );
  const plain = paintText(summary, { width: "unbounded", colors: false }).join("");
  expect(plain).toContain("Found 1 pack, 2 skills, 1 rule");
});
