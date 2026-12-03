import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";

import { AgentExtensionRecommendationSchema } from "./agent-extensions.js";

describe("AgentExtensionRecommendationSchema", () => {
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
