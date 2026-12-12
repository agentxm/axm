import * as Option from "effect/Option";
import { describe, expect, expectTypeOf, it } from "vitest";

import {
  detectMachineOutputDocumentKind,
  type MachineOutputDocumentKind,
} from "../machine-output-api.js";

describe("machine-output document contract", () => {
  it("rejects a flat payload with no document envelope", () => {
    expect(detectMachineOutputDocumentKind({ status: "failed" })).toEqual(Option.none());
  });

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
    const result = detectMachineOutputDocumentKind(document);
    expectTypeOf(result).toEqualTypeOf<Option.Option<MachineOutputDocumentKind>>();
    expect(Option.getOrUndefined(result)).toBe(expected);
  });
});
