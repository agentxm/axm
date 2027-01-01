import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import {
  decodeSourceSegment,
  localSourceCoordinates,
  encodeSourceSegment,
  encodeSourcePath,
  localPackageRoot,
  sourceUrlCoordinates,
} from "./source-address.js";

describe("source address spelling", () => {
  it.each([
    ["CON", "~43ON"],
    ["aux.txt", "~61ux.txt"],
    ["file.", "file~2e"],
    ["file ", "file~20"],
    ["~2e", "~7e2e"],
    ["a:b", "a~3ab"],
    ["café", "caf~c3~a9"],
    ["_local", "~5flocal"],
    ["_package", "~5fpackage"],
    [".AXM", "~2eAXM"],
    ["axm.json", "~61xm.json"],
    ["plugin.axm-backup", "plugin~2eaxm-backup"],
    ["PLUGIN.AXM-STAGING", "PLUGIN~2eAXM-STAGING"],
  ])("preserves %s as the portable segment %s", (segment, spelling) => {
    expect(Result.getOrThrow(encodeSourceSegment(segment))).toBe(spelling);
    expect(Result.getOrThrow(decodeSourceSegment(spelling))).toBe(segment);
  });

  it.each([
    ["an empty segment", ""],
    ["the current directory", "."],
    ["the parent directory", ".."],
    ["a slash", "one/two"],
    ["a backslash", "one\\two"],
    ["a NUL", "\u0000"],
    ["a lone surrogate", "\ud800"],
    ["256 ASCII bytes", "x".repeat(256)],
    ["256 bytes after escaping", "x".repeat(250) + "é"],
  ])("refuses %s", (_reason, segment) => {
    expect(Result.isFailure(encodeSourceSegment(segment))).toBe(true);
  });

  it("accepts a 255-byte spelling including escaped UTF-8 bytes", () => {
    const prefix = "x".repeat(249);
    expect(Result.getOrThrow(encodeSourceSegment(prefix + "é"))).toBe(prefix + "~c3~a9");
  });

  it("counts separators in the 4095-byte path budget", () => {
    const full = "x".repeat(255);
    const parents = Array.from({ length: 15 }, () => full);
    expect(Result.getOrThrow(encodeSourcePath([...parents, full]))).toHaveLength(4095);
    expect(Result.isFailure(encodeSourcePath([...parents, "x".repeat(254), "y"]))).toBe(true);
  });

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
    ["credentials", "https://user:secret@example.com/repo"],
    ["a query", "https://example.com/repo?token=secret"],
    ["a fragment", "https://example.com/repo#secret"],
    ["an encoded separator", "https://example.com/a%2fb"],
    ["double-encoded traversal", "https://example.com/%252e%252e"],
  ])("refuses %s in a source URL without exposing the value", (_label, url) => {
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
  it.each([
    ["relative traversal", "../outside"],
    ["absolute traversal", "/opt/../outside"],
    ["a drive-relative path", "C:relative"],
    ["a lone surrogate", "\ud800"],
  ])("rejects %s", (_label, source) => {
    expect(Result.isFailure(localSourceCoordinates(source))).toBe(true);
  });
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
