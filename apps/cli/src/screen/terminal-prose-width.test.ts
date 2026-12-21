import { describe, expect, it } from "vitest";

import { callout, next, paintText, paragraph } from "./paint-text.js";
import { displayWidth } from "./width.js";

describe("Explanatory text", () => {
  const reason =
    "AXM checks the downloaded files before applying changes and stops if an update would grant new permissions";
  const command = "axm update --directory /home/me/work/" + "project-".repeat(10) + "tools";
  const doc = [
    callout({ tone: "warn", title: "Review the plan", children: [paragraph({ text: reason })] }),
    next({ actions: [{ cmd: command, description: reason }] }),
  ];

  it.each([40, 80, 120, 200])("keeps the command whole at %i columns", (width) => {
    const lines = paintText(doc, { width, colors: false }).map((line) => line.trimEnd());
    expect(lines.map((line) => line.trim())).toContain(command);
    for (const line of lines) {
      if (line.trim() !== command)
        expect(displayWidth(line)).toBeLessThanOrEqual(Math.min(width, 96));
    }
    expect(
      lines
        .map((line) => line.trim())
        .join(" ")
        .split(reason),
    ).toHaveLength(3);
  });

  it("leaves the same explanations whole on a pipe", () => {
    const lines = paintText(doc, { width: "unbounded", colors: false });
    expect(lines.filter((line) => line.includes(reason))).toHaveLength(2);
  });
});
