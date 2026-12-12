import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import { httpSourceKind } from "./http-artifact.js";
import { isWorkspaceSourceLocator } from "./workspace.js";
import { SourceNamespaceSchema, SourceSubPathSchema } from "./types.js";

describe("source types", () => {
  it("distinguishes the workspace marker from a relative path with the same name", () => {
    expect(isWorkspaceSourceLocator("workspace")).toBe(true);
    expect(isWorkspaceSourceLocator("./workspace")).toBe(false);
  });

  it.each([
    ["https://example.org/.well-known/agent-skills/index.json", "index"],
    ["https://example.org/review/SKILL.md", "skill-md"],
    ["https://example.org/review.TAR.GZ?download=yes", "archive"],
    ["https://example.org/review?file=review.zip", undefined],
    ["http://example.org/review.zip", undefined],
  ] as const)("classifies %s by secure protocol and pathname", (url, kind) => {
    expect(httpSourceKind(new URL(url))).toBe(kind);
  });

  it("rejects namespace traversal", () => {
    expect(() => Schema.decodeUnknownSync(SourceNamespaceSchema)("group/../repo")).toThrow();
  });

  it.each(["..", "a/..", "a/../b", "a\n/.."])(
    "rejects subpath traversal segments in %j",
    (value) => {
      expect(() => Schema.decodeUnknownSync(SourceSubPathSchema)(value)).toThrow();
    },
  );
});
