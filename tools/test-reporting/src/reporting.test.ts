import { expect, it } from "vitest";
import { makeTestReporting } from "./reporting.js";

it("keeps a focused run from overwriting the full suite results", () => {
  const full = makeTestReporting({ project: "cli" });
  const focused = makeTestReporting({ project: "cli", suite: "cli-screen" });
  expect(full.outputFile).toEqual({ junit: expect.stringMatching(/cli\/junit\.xml$/u) });
  expect(focused.outputFile).toEqual({ junit: expect.stringMatching(/cli-screen\/junit\.xml$/u) });
});
