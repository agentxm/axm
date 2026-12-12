import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ExtensionNameSchema, extensionTypes, extensionTypeForManifestFilename,
  isExtensionType, isExtensionTypePlural, manifestFilenameForType,
  toExtensionTypePlural, toExtensionType,
} from "./common.js";
import {
  isInstallableExtensionType, isInstallableExtensionTypePlural, toInstallableExtensionType,
  toInstallableExtensionTypePlural,
} from "./installable-types.js";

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

describe("Extension type names", () => {
  it("preserves the exact route and manifest for a literal type", () => {
    expectTypeOf(toExtensionTypePlural("mcp-server")).toEqualTypeOf<"mcps">();
    expectTypeOf(manifestFilenameForType("mcp-server")).toEqualTypeOf<"mcp.json">();
    expectTypeOf<"skill">().not.toExtend<Parameters<typeof toExtensionType>[0]>();
    expect(extensionTypeForManifestFilename("other.json")).toBeUndefined();
    expect(isExtensionType("mcps")).toBe(false);
    expect(isExtensionTypePlural("mcp-server")).toBe(false);
    expect(isInstallableExtensionType("mcps")).toBe(false);
    expect(isInstallableExtensionTypePlural("mcp-server")).toBe(false);
  });

  it.each(extensionTypes)("recovers %s from either its manifest or plural route", (type) => {
    const segment = toExtensionTypePlural(type);
    expect(toExtensionType(segment)).toBe(type);
    expect(extensionTypeForManifestFilename(manifestFilenameForType(type))).toBe(type);
    expect(isInstallableExtensionType(type)).toBe(true);
    expect(isInstallableExtensionTypePlural(segment)).toBe(true);
    expect(toInstallableExtensionType(segment)).toBe(type);
    expect(toInstallableExtensionTypePlural(type)).toBe(segment);
  });
});
