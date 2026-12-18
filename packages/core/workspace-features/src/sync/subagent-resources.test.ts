import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { applySync, expectResolved, makeSyncFixture } from "../testing/sync-fixture.js";

describe("Subagent resource ownership", () => {
  it.effect(
    "refuses an invalid resource before retiring the same package's recorded native output",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["codex", "cursor"],
          subagents: { review: "workspace" },
        },
        files: {
          "subagents/review/subagent.json": JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name: "review",
            version: "1.0.0",
            description: "Review",
            core: { instructions: "core.md" },
            implementations: { codex: { kind: "native", source: "review.toml" } },
          }),
          "subagents/review/review.toml":
            'name = "review"\ndescription = "Review"\ndeveloper_instructions = "Review."\nmodel_instructions_file = "instructions.md"\n',
          "subagents/review/core.md": "Review the project.",
          "subagents/review/instructions.md": "Review the complete change.",
        },
      });
      return Effect.gen(function* () {
        expect(deriveOperationOutcome(expectResolved(yield* workspace.provide(applySync())))).toBe(
          "applied",
        );
        const codex = workspace.readFile(".codex/agents/review.toml");
        const cursor = workspace.readFile(".cursor/agents/review.md");
        const lock = workspace.readFile("axm.lock");
        workspace.remove("subagents/review/instructions.md");
        const result = yield* workspace.provide(applySync()).pipe(Effect.result);
        expect(workspace.readFile(".codex/agents/review.toml")).toBe(codex);
        expect(workspace.readFile(".cursor/agents/review.md")).toBe(cursor);
        expect(workspace.readFile("axm.lock")).toBe(lock);
        expect(
          Result.isFailure(result) ||
            (result.success._tag === "Resolved" &&
              deriveOperationOutcome(result.success.operationResult) === "failed"),
        ).toBe(true);
      }).pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(workspace.cleanup)));
    },
    30_000,
  );
});
