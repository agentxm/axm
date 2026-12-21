import { describe, expect, it } from "@effect/vitest";
import { axmBooleanEnabled } from "@agentxm/host-primitives";

describe("AXM on/off vocabulary", () => {
  for (const row of [
    { value: "1", off: true, on: true },
    { value: "true", off: true, on: true },
    { value: "0", off: false, on: false },
    { value: "false", off: false, on: false },
    ...[undefined, "", "TRUE", "False", "yes", "on", "2", " true "].map((value) => ({
      value,
      off: false,
      on: true,
    })),
  ]) {
    it(`honors explicit values and both defaults for ${String(row.value)}`, () => {
      expect(axmBooleanEnabled(row.value, false)).toBe(row.off);
      expect(axmBooleanEnabled(row.value, true)).toBe(row.on);
    });
  }
});
