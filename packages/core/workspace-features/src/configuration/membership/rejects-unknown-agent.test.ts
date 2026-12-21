import { renderSuggestedAction } from "@agentxm/workspace-kernel/operations";
import { describe, expect, it } from "@effect/vitest";

import * as Result from "effect/Result";

import { validateAgentId } from "../index.js";

describe("Unsupported coding-agent identifiers", () => {
  it("names the nearest supported identifier for a near miss", () => {
    const failure = validateAgentId("claude-cod").pipe(Result.flip, Result.getOrThrow);

    expect(failure.category).toBe("validation");
    expect(failure.detail).toContain("claude-cod");
    expect(failure.suggestions?.map(renderSuggestedAction)).toEqual([
      expect.objectContaining({
        description: expect.stringContaining("claude-code"),
        cmd: "axm agents add claude-code",
      }),
    ]);
  });

  it("points at the supported identifiers when nothing is close", () => {
    const failure = validateAgentId("zzzzzzzzzzzzzzzzzzzzzzzzzzzzz").pipe(
      Result.flip,
      Result.getOrThrow,
    );

    expect(failure.category).toBe("validation");
    expect(failure.suggestions?.map(renderSuggestedAction)).toEqual([
      expect.objectContaining({ cmd: "axm agents list --available" }),
    ]);
  });
});
