import { describe, expect, it } from "@effect/vitest";
import { mcpAgentSyncOutcome } from "./sync.js";

describe("agent results with multiple native targets", () => {
  it("keeps the worst terminal result and every completed write", () => {
    const targets = [
      { path: "first.json", change: "created" as const },
      { path: "second.json", change: "updated" as const },
    ];
    expect(
      mcpAgentSyncOutcome(
        [
          {
            _tag: "unverified",
            agentId: "cursor",
            reason: "A further native location is unresolved",
          },
          { _tag: "unsupported", agentId: "cursor", reason: "An entry cannot be represented" },
        ],
        targets,
      ),
    ).toEqual({ _tag: "failed", reason: "A further native location is unresolved", targets });
  });
});
