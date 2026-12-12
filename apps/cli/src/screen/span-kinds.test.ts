import * as textFormat from "./paint-text.js";
import { describe, expect, it } from "vitest";

import type { Text } from "./doc.js";
import { paintText } from "./paint-text.js";
import { invocation } from "./presenter-helpers.js";

const paint = (text: Text, width: number) =>
  paintText([textFormat.paragraph({ text })], { width, colors: false }).join("\n");

describe("span kinds", () => {
  it("keeps punctuation with a copyable value at a line break", () => {
    const line = paint(
      [{ text: "Compare " }, { text: "ABCD-EFGHIJK", kind: "identifier" }, { text: "." }],
      20,
    );
    expect(line).toBe("Compare\nABCD-EFGHIJK.");
  });

  it("never breaks a command a person copies", () => {
    const long = "axm update @acme-enterprise/skills/incident-review --reinstall";
    expect(paint([{ text: "Run " }, ...invocation(long)], 30).split("\n")).toContain(long);
  });
});
