import { describe, expect, it } from "vitest";
import { runtimePinsFromMise } from "./ci-toolchain.js";

describe("release verifier toolchain", () => {
  it("selects the runtime pins from the tools table alone", () => {
    expect(
      runtimePinsFromMise(`
      [tools]
      node = "26.1.0"
      pnpm = "13.2.1"
      bun = "2.0.3"
      other = "latest"
      [env]
      node = "latest"
    `),
    ).toEqual({ node: "26.1.0", pnpm: "13.2.1", bun: "2.0.3" });
  });

  it.each(["", 'pnpm = "12"', 'pnpm = "12.3.4 --other-option"'])(
    "refuses missing or non-exact verifier pins (%s)",
    (setting) => {
      expect(() =>
        runtimePinsFromMise(`[tools]
        node = "26.1.0"
        bun = "2.0.3"
        ${setting}
      `),
      ).toThrow();
    },
  );
});
