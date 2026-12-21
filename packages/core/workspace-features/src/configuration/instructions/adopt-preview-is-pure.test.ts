import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { AdoptInstructionRegion } from "../index.js";
import { makeConfigurationFixture } from "../testing.js";

describe("Instruction region adoption preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });
  for (const valid of [true, false]) {
    it.effect(`preserves both scopes when the preview ${valid ? "is ready" : "is refused"}`, () => {
      const world = makeConfigurationFixture({
        settings: { owner: "@acme", agents: ["codex"], rules: { guide: "workspace" } },
        files: {
          "AGENTS.md": valid
            ? "<!-- axm:rules -->\nExisting body\n<!-- /axm:rules -->\n"
            : "# Authored instructions\n",
          "rules/guide/rule.json": JSON.stringify({
            owner: "@acme",
            type: "rule",
            name: "guide",
            version: "1.0.0",
          }),
          "rules/guide/src/RULE.md": "Canonical guide body.\n",
        },
        homeFiles: { ".axm/workspace/axm.json": "{}\n", "AGENTS.md": "# User instructions\n" },
      });
      cleanups.push(world.cleanup);
      return world
        .provide(
          Effect.gen(function* () {
            const before = world.snapshot();
            const homeBefore = world.homeSnapshot();
            const prepared = yield* AdoptInstructionRegion.prepare({ region: "rules" }).pipe(
              Effect.result,
            );
            expect(prepared._tag).toBe(valid ? "Success" : "Failure");
            if (prepared._tag === "Success") {
              expect(
                deriveOperationOutcome(
                  yield* AdoptInstructionRegion.previewOrApply(
                    prepared.success,
                    previewPlanExecution,
                  ),
                ),
              ).toBe("previewed");
            }
            expect(world.snapshot()).toEqual(before);
            expect(world.homeSnapshot()).toEqual(homeBefore);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });
  }
});
