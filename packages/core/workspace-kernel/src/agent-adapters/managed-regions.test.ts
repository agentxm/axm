import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import {
  inspectManagedRegion,
  renderManagedRegion,
  verifyRenderedRegion,
  type WritableManagedRegionState,
} from "./managed-regions.js";

const writable = (content: string): WritableManagedRegionState => {
  const state = inspectManagedRegion(content, "rules", "markdown");
  if (state.state === "malformed") throw new Error(state.message);
  return state;
};

const render = (content: string, body: string) =>
  Option.map(
    renderManagedRegion({
      content,
      state: writable(content),
      region: "rules",
      syntax: "markdown",
      body,
    }),
    ({ content: rendered }) => rendered,
  );

describe("renderManagedRegion", () => {
  it("starts a new region on its own line after an unterminated file", () => {
    expect(render("# A", "B")).toEqual(
      Option.some("# A\n<!-- axm:rules -->\nB\n<!-- /axm:rules -->\n"),
    );
  });
});

describe("verifyRenderedRegion", () => {
  it("refuses a body containing an unclosed code block", () => {
    const before = "# A\n";
    const after = Option.getOrElse(render(before, "```\ncode"), () => before);
    expect(
      Result.isFailure(
        verifyRenderedRegion({
          before,
          after,
          region: "rules",
          syntax: "markdown",
          withdrawn: false,
        }),
      ),
    ).toBe(true);
  });
});
