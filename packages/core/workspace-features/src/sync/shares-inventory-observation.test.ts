import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { SyncWorkspace } from "./sync-workspace.js";
import { applySync, makeSyncFixture, syncRequest } from "../testing/sync-fixture.js";
import { writeLocalSkillPackage } from "../testing/local-packages.js";

describe("Sync inventory observation", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("rechecks observed inventory before applying a prepared sync", () => {
    const names = ["review", "triage"];
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        skills: Object.fromEntries(names.map((name) => [name, `./vendor/${name}`])),
      },
    });
    cleanups.push(workspace.cleanup);
    for (const name of names) writeLocalSkillPackage(workspace.root, { name });

    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          workspace.remove(".claude/skills/review");
          const candidate = yield* SyncWorkspace.prepare(syncRequest());
          if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a repair plan");
          yield* SyncWorkspace.previewOrApply(candidate, previewPlanExecution);
          workspace.remove(".claude/skills/triage");
          const before = workspace.snapshot();
          const result = yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
          expect(deriveOperationOutcome(result)).toBe("blocked");
          expect(result.blocking?.class).toBe("stale-candidate");
          expect(workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
