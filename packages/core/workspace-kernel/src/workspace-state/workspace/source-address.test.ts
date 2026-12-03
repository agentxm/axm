import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import {
  decodeSourceSegment,
  localSourceCoordinates,
  encodeSourceSegment,
  localPackageRoot,
  sourceUrlCoordinates,
} from "./source-address.js";

describe("source address spelling", () => {
  it.each(["CON", "aux.txt", "file.", "file ", "~2e", "a:b", "café", "_local"])(
    "round-trips %s without filesystem-reserved spelling",
    (segment) => {
      const encoded = Result.getOrThrow(encodeSourceSegment(segment));
      expect(Result.getOrThrow(decodeSourceSegment(encoded))).toBe(segment);
      expect(encoded).not.toMatch(/[<>:"/\\|?*]/u);
      expect([...encoded].every((character) => character.charCodeAt(0) >= 32)).toBe(true);
      expect(encoded).not.toMatch(/[. ]$/u);
    },
  );

  it.each([".AXM", "axm.json"])("separates %s from workspace ownership markers", (segment) => {
    const encoded = Result.getOrThrow(encodeSourceSegment(segment));
    expect(encoded.toLowerCase()).not.toBe(segment.toLowerCase());
    expect(Result.getOrThrow(decodeSourceSegment(encoded))).toBe(segment);
  });

  it.each(["plugin.axm-backup", "PLUGIN.AXM-STAGING"])(
    "separates %s from materialization scratch paths",
    (segment) => {
      const encoded = Result.getOrThrow(encodeSourceSegment(segment));
      expect(encoded).not.toMatch(/\.axm-(?:staging|backup)$/iu);
      expect(Result.getOrThrow(decodeSourceSegment(encoded))).toBe(segment);
    },
  );

  it.each(["", "..", "one/two", "one\\two", "\u0000", "x".repeat(256)])(
    "refuses unsafe or oversized segments",
    (segment) => {
      expect(Result.isFailure(encodeSourceSegment(segment))).toBe(true);
    },
  );

  it.each(["~2e~2e", "~2f", "~61"])("refuses noncanonical encoded spelling %s", (encoded) => {
    expect(Result.isFailure(decodeSourceSegment(encoded))).toBe(true);
  });

  it("preserves forge namespaces, ports and path case", () => {
    expect(
      Result.getOrThrow(
        sourceUrlCoordinates(
          new URL("ssh://git@GitLab.EXAMPLE:2222/Engineering/Platform/extensions.git"),
        ),
      ),
    ).toEqual(["gitlab.example:2222", "Engineering", "Platform", "extensions.git"]);
  });

  it.each([
    "https://user:secret@example.com/repo",
    "https://example.com/repo?token=secret",
    "https://example.com/a%2fb",
    "https://example.com/%252e%252e",
  ])("refuses ambiguous or credential-bearing URLs without exposing their values", (url) => {
    const result = sourceUrlCoordinates(new URL(url));
    expect(Result.isFailure(result)).toBe(true);
    if (Result.isFailure(result)) expect(result.failure.detail).not.toContain("secret");
  });
});

describe("local source coordinates", () => {
  it.each([
    ["vendor/plugin", ["project", "vendor", "plugin"]],
    ["/opt/plugins/review", ["absolute", "root", "opt", "plugins", "review"]],
    ["c:/plugins/review", ["absolute", "drive-C", "plugins", "review"]],
    ["//server/share/review", ["absolute", "unc", "server", "share", "review"]],
  ])("preserves the anchor of %s", (source, coordinates) => {
    expect(Result.getOrThrow(localSourceCoordinates(source))).toEqual(coordinates);
  });
  it.each(["../outside", "/opt/../outside", "C:relative", "\ud800"])(
    "rejects unsafe address %s",
    (source) => {
      expect(Result.isFailure(localSourceCoordinates(source))).toBe(true);
    },
  );
});

describe("local package root", () => {
  it.each([
    ["skills/review", "skills/review", "."],
    ["vendor/plugin/skills/review", "skills/review", "vendor/plugin"],
    ["vendor/plugin", "skills/review", "vendor/plugin"],
  ])("selects %s with component %s at %s", (path, componentPath, root) => {
    expect(localPackageRoot(path, componentPath)).toBe(root);
  });
});
