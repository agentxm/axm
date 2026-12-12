import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ExtensionNameSchema,
  extensionTypes,
  extensionTypeForManifestFilename,
  PackMemberConstraintSchema,
  packMemberRegistrySource,
  packMemberVersionRange,
  toAuthor,
  isExtensionType,
  isExtensionTypePlural,
  manifestFilenameForType,
  toExtensionTypePlural,
  toExtensionType,
} from "./common.js";
import {
  isInstallableExtensionType,
  isInstallableExtensionTypePlural,
  toInstallableExtensionType,
  toInstallableExtensionTypePlural,
} from "./installable-types.js";
import { FqnInvalidError, parseFqnOrThrow } from "./fqn.js";
import { normalizeSlug } from "./handle.js";
import {
  formatFqn,
  handleFromSlug,
  parseLicenseExpression,
  splitExtensionReference,
} from "./index.js";

describe("manifest fields", () => {
  it("accepts a compound SPDX expression or the private license marker and reports malformed input", () => {
    expect(Result.isSuccess(parseLicenseExpression("MIT OR Apache-2.0"))).toBe(true);
    expect(Result.isSuccess(parseLicenseExpression("UNLICENSED"))).toBe(true);
    const invalid = parseLicenseExpression("MIT OR");
    expect(Result.isFailure(invalid)).toBe(true);
    if (Result.isFailure(invalid)) expect(invalid.failure.length).toBeGreaterThan(0);
  });

  it("retains supplied author contact details while representing absent fields explicitly", () => {
    expect(toAuthor({ name: "Ada", url: "https://example.org" })).toEqual({
      name: "Ada",
      email: Option.none(),
      url: Option.some("https://example.org"),
    });
  });

  it("preserves the member range whether the Pack supplies the Registry or the member names it", () => {
    const decode = Schema.decodeUnknownSync(PackMemberConstraintSchema);
    const inherited = decode("^1.2.0");
    const explicit = decode({
      source: { type: "registry", url: "https://Registry.Example.org/" },
      versionRange: "^1.2.0",
    });
    expect(packMemberVersionRange(inherited)).toBe("^1.2.0");
    expect(packMemberVersionRange(explicit)).toBe("^1.2.0");
    expect(packMemberRegistrySource(inherited)).toBeUndefined();
    expect(packMemberRegistrySource(explicit)?.url.href).toBe("https://registry.example.org");
  });
});

describe("extension identity", () => {
  it("normalizes a bare owner and separates the version before parsing the identity", () => {
    const owner = handleFromSlug(normalizeSlug("  ACME  "));
    const { name, constraint } = splitExtensionReference(`${owner}/skills/review@^1.2.0`);
    const parts = parseFqnOrThrow(name);
    expect(parts.owner).toBe("@acme");
    expect(formatFqn(parts)).toBe("@acme/skills/review");
    expect(constraint).toBe("^1.2.0");
  });

  it("rejects prefixed slugs and noncanonical names when decoding literals", () => {
    expect(() => normalizeSlug("@acme")).toThrow();
    expect(() => parseFqnOrThrow("@acme/skill/review")).toThrow(FqnInvalidError);
  });
});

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
