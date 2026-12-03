import { describe, expect, it } from "vitest";

import { selectLoginStrategy } from "./login-strategy.js";

describe("selectLoginStrategy", () => {
  it("uses device code in non-interactive mode", () => {
    expect(selectLoginStrategy({ deviceCode: false, unattended: true }, {})).toBe("device-code");
  });
});
