import { expect, it } from "vitest";
import { displayWidth, stripTerminalFormatting, truncateLine } from "./width.js";

it("fits linked text without counting the URL or splitting emoji", () => {
  const linked = "\x1b]8;;https://axm.sh\x1b\\👩‍💻axm\x1b]8;;\x1b\\";
  expect(displayWidth(linked)).toBe(5);
  const shortened = truncateLine(linked, 3);
  expect(stripTerminalFormatting(shortened)).toBe("👩‍💻…");
  expect(shortened.endsWith("\x1b]8;;\x1b\\")).toBe(true);
});
