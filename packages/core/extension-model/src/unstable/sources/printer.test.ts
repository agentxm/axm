import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { extensionName, handle } from "../test-helpers.js";
import { printSourceParams } from "./printer.js";
import { parseInputPattern } from "./parser.js";

describe("printSourceParams", () => {
  it.each([
    ["my/skills", "./my/skills"],
    [".", "./"],
    ["C:/skills", "C:/skills"],
  ] as const)("prints local path %s", (path, expected) => {
    const printed = printSourceParams({ type: "local", path });
    expect(printed).toBe(expected);
    expect(Option.getOrUndefined(parseInputPattern(printed))?.pattern).toEqual({
      pattern: "file-path-pattern",
      path: printed,
    });
  });

  it("prints source parameters", () => {
    expect(
      printSourceParams({
        type: "git",
        url: new URL("https://github.com/acme/widgets.git"),
        ref: Option.some("main"),
        subPath: Option.some("skills/foo"),
      }),
    ).toBe("github:acme/widgets//skills/foo@main");
    expect(
      printSourceParams({
        type: "git",
        url: new URL("https://dev.azure.com/acme/platform/_git/widgets"),
        ref: Option.some("main"),
        subPath: Option.some("skills/foo"),
      }),
    ).toBe("azurerepos:acme/platform/widgets//skills/foo@main");
    expect(
      printSourceParams({
        type: "git",
        url: new URL("https://gitlab.com/group/subgroup/widgets.git"),
        ref: Option.some("v2"),
        subPath: Option.some("packages/tool"),
      }),
    ).toBe("gitlab:group/subgroup/widgets//packages/tool@v2");
    expect(
      printSourceParams({
        type: "workspace",
        owner: handle("@acme"),
        extensionType: "skill",
        name: extensionName("review"),
      }),
    ).toBe("workspace:@acme/skills/review");
  });
});
