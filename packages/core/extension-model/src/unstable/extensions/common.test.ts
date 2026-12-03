import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { ExtensionNameSchema } from "./common.js";

describe("ExtensionName", () => {
  it("rejects names with uppercase letters", () => {
    const result = Schema.decodeUnknownResult(ExtensionNameSchema)("BatSignal");
    expect(Result.isFailure(result)).toBe(true);
  });

  it("rejects names longer than 64 characters", () => {
    const result = Schema.decodeUnknownResult(ExtensionNameSchema)("a".repeat(65));
    expect(Result.isFailure(result)).toBe(true);
  });
});
