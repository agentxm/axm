import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";

import {
  AgentExtensionRecommendationSchema,
  RegistryDiscoveryRecommendationSchema,
} from "./agent-extensions.js";

describe("AgentExtensionRecommendationSchema", () => {
  it("accepts logical embedded directories only in publisher metadata", () => {
    const decode = Schema.decodeUnknownResult(AgentExtensionRecommendationSchema, {
      onExcessProperty: "error",
    });
    const declaration = {
      ref: "@acme/skills/review",
      source: { type: "package", path: "skills/review" },
    };
    expect(Result.isSuccess(decode(declaration))).toBe(true);
    expect(
      Result.isSuccess(decode({ ...declaration, source: { type: "package", path: "." } })),
    ).toBe(true);
    expect(
      Result.isFailure(
        Schema.decodeUnknownResult(RegistryDiscoveryRecommendationSchema)(declaration),
      ),
    ).toBe(true);
    for (const path of [
      "",
      "/",
      "//server/share",
      "C:/review",
      String.raw`C:\review`,
      "..",
      "review//name",
      "review/./name",
      "review/../name",
      "review/",
      "review?x",
      "review#x",
      "%2e%2e",
      "review*",
      "review\n",
    ]) {
      expect(
        Result.isFailure(decode({ ...declaration, source: { type: "package", path } })),
        path,
      ).toBe(true);
    }
    for (const extra of ["url", "name", "revision", "versionRange", "other"]) {
      expect(
        Result.isFailure(
          decode({ ...declaration, source: { ...declaration.source, [extra]: "x" } }),
        ),
      ).toBe(true);
      expect(Result.isFailure(decode({ ...declaration, [extra]: "x" }))).toBe(true);
    }
  });

  it("rejects versionRange for non-Registry sources", () => {
    const decodeEntry = Schema.decodeUnknownResult(AgentExtensionRecommendationSchema);

    expect(
      Result.isFailure(
        decodeEntry({
          ref: "@acme/skills/code-review",
          source: { type: "git", url: "https://github.com/acme/extensions.git" },
          versionRange: "^1.0.0",
        }),
      ),
    ).toBe(true);
  });
});
