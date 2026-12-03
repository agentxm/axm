import { describe, expect, it } from "vitest";

import { resolveCliOutputPolicy } from "./output-policy.js";

describe("resolveCliOutputPolicy", () => {
  it("keeps a terminal still when a person asks for less motion", () => {
    const policy = resolveCliOutputPolicy({
      stdoutIsTTY: true,
      stderrIsTTY: true,
      env: { AXM_NO_ANIMATION: "1" },
    });
    expect(policy.animate).toBe(false);
    expect(policy.stderrColors).toBe(true);
  });
});
