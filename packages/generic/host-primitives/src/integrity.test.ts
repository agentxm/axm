import { createHash } from "node:crypto";
import { describe, expect, it } from "@effect/vitest";
import { sha512Integrity } from "./integrity.js";

describe("SHA-512 integrity", () => {
  it("computes SRI format from bytes", () => {
    const bytes = new TextEncoder().encode("hello world");
    const expected = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
    expect(sha512Integrity(bytes)).toBe(expected);
  });
});
