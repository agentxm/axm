import { describe, expect, it } from "vitest";
import { nodeLineErrors, runtimePinsFromMise } from "./ci-toolchain.js";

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

describe("workspace Node line", () => {
  const line = {
    pin: "24.23.0",
    engines: [
      ["package.json", ">=24.21.0"],
      ["apps/cli/package.json", ">=24.21.0"],
      ["tools/private/package.json", undefined],
    ],
    typesNode: "24.19.4",
  } as const;

  it("lets the pin lead one shared floor within its major line", () => {
    expect(nodeLineErrors(line)).toEqual([]);
    expect(nodeLineErrors({ ...line, pin: "24.21.0" })).toEqual([]);
  });

  it.each([
    ["a manifest declaring another floor", { engines: [...line.engines, ["x", ">=24.20.0"]] }],
    ["no declared floor", { engines: [] }],
    ["a range that is not an exact floor", { engines: [["package.json", "^24.21.0"]] }],
    ["a pin below the floor", { pin: "24.20.9" }],
    ["a pin on a later major", { pin: "26.0.0" }],
    ["Node types for another major", { typesNode: "26.0.1" }],
    ["missing Node types", { typesNode: undefined }],
  ] as const)("rejects %s", (_name, change) => {
    expect(nodeLineErrors({ ...line, ...change })).toHaveLength(1);
  });
});
