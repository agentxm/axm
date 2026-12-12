import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import {
  EXTENSION_METADATA_MAX_BYTES,
  EXTENSION_METADATA_MAX_DEPTH,
  extensionMetadataCompactByteLength,
  extensionMetadataContainerDepth,
  ExtensionMetadataSchema,
} from "./index.js";

const metadataAtByteLength = (bytes: number) => ({
  value: "x".repeat(bytes - 12),
});

const metadataAtDepth = (depth: number): unknown => {
  let value: unknown = null;
  for (let current = 1; current < depth; current += 1) {
    value = { nested: value };
  }
  return { nested: value };
};

describe("ExtensionMetadataSchema", () => {
  const decode = Schema.decodeUnknownResult(ExtensionMetadataSchema);

  it("counts UTF-8 bytes and nested containers separately", () => {
    const metadata = { a: ["é"] };
    expect(extensionMetadataCompactByteLength(metadata)).toBe(12);
    expect(extensionMetadataContainerDepth(metadata)).toBe(2);
  });

  it("rejects the first byte beyond the compact UTF-8 byte limit", () => {
    expect(Result.isFailure(decode(metadataAtByteLength(EXTENSION_METADATA_MAX_BYTES + 1)))).toBe(
      true,
    );
  });

  it("rejects the first container beyond the depth limit", () => {
    expect(Result.isFailure(decode(metadataAtDepth(EXTENSION_METADATA_MAX_DEPTH + 1)))).toBe(true);
  });
});
