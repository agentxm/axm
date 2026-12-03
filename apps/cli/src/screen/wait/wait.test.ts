import { describe, expect, it } from "@effect/vitest";

import { reduceWaitKey } from "./wait.js";

describe("reduceWaitKey", () => {
  it("stops on escape and on an interrupt", () => {
    const keys = { open: true, copy: true };
    expect(reduceWaitKey({ name: "escape", ctrl: false }, keys)).toBe("stop");
    expect(reduceWaitKey({ name: "c", ctrl: true }, keys)).toBe("stop");
    expect(reduceWaitKey({ name: "d", ctrl: true }, keys)).toBe("stop");
  });
});
