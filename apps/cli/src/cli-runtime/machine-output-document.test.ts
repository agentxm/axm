import * as Option from "effect/Option";
import { describe, expect, it } from "vitest";

import { detectMachineOutputDocumentKind } from "./machine-output-document.js";

const kindOf = (input: unknown): string | undefined =>
  Option.getOrUndefined(detectMachineOutputDocumentKind(input));

describe("machine-output document contract", () => {
  it.each([
    [
      { ok: false, mode: "apply", outcome: "failed", result: { status: "failed" } },
      "result-envelope-v1",
    ],
    [
      { ok: false, code: "usage", title: "Usage error", detail: "Invalid arguments" },
      "error-envelope-v1",
    ],
  ])("structurally detects %#", (document, expected) => {
    expect(kindOf(document)).toBe(expected);
  });
});
