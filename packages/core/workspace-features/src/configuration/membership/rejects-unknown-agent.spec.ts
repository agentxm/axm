import { renderSuggestedAction } from "@agentxm/workspace-kernel/operations";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Result from "effect/Result";

import { validateAgentId } from "../index.js";

export const specification = defineSpecification({
  requirement: "cli/agents/capabilities/rejects-unknown-agent",
  title: "A request naming an unsupported coding agent is refused with corrective guidance",
  statement:
    "When a membership or capability request names a coding-agent identifier outside the configurable catalog, AXM shall refuse it before any membership change or report is produced and shall name the nearest supported identifier, or how to list the supported identifiers when none is close.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics"],
  methods: ["example"],
  derivedFrom: [
    "packages/core/workspace-features/src/configuration/membership/validate-agent-ids.ts",
    "cli/agent-selection-is-membership-or-filter",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "cli/agent-selection-is-membership-or-filter separately refuses an unsupported id supplied through the --agent option at parse time; whether that rule should cite this one as the authority for corrective guidance, or stay a distinct parse-time rule, is undecided.",
  ],
});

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
      const failure = validateAgentId("zzzzzzzzzzzzzzzzzzzzzzzzzzzzz").pipe(Result.flip, Result.getOrThrow);

      expect(failure.category).toBe("validation");
      expect(failure.suggestions?.map(renderSuggestedAction)).toEqual([
        expect.objectContaining({ cmd: "axm agents list --available" }),
      ]);
  });
});
