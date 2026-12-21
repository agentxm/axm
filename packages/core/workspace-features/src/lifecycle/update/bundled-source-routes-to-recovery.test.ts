import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  deriveOperationOutcome,
  previewPlanExecution,
  type PlanExecution,
} from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import { bundledAxmSkillAsset, makeLifecycleFixture } from "../testing.js";
import { applyInstall, installRequest } from "../../testing/install-world.js";
import { UpdateExtensions } from "./update-extensions.js";
import { targetedUpdateRequest } from "./test-helpers.js";

const AXM_SKILL = "@agentxm/skills/axm";

describe("Targeted update of a bundled official skill", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("is blocked without Registry access in preview and in apply", () => {
    // `sources: "none"` is a source world that refuses: every fetch and every
    // named-registry lookup dies, so a run that reached for a Registry fails
    // this example instead of quietly succeeding.
    const workspace = makeLifecycleFixture({
      sources: "none",
      settings: { owner: "@agentxm", agents: ["claude-code"] },
    });
    cleanups.push(workspace.cleanup);
    const modes: ReadonlyArray<{ readonly mode: string; readonly execution: PlanExecution }> = [
      { mode: "preview", execution: previewPlanExecution },
      { mode: "apply", execution: preapprovedPlanExecution },
    ];
    return workspace
      .provide(
        Effect.gen(function* () {
          const installed = yield* applyInstall(
            installRequest({
              type: "skill",
              subject: { kind: "bundled" },
              planName: "Install bundled AXM skill",
            }),
          );
          expect(deriveOperationOutcome(installed)).toBe("applied");
          const before = workspace.snapshot();

          for (const { mode, execution } of modes) {
            const candidate = yield* UpdateExtensions.prepare(
              targetedUpdateRequest({ source: AXM_SKILL }),
            );

            expect(candidate.outcome, mode).toBe("blocked");
            if (candidate.outcome !== "blocked") return;
            expect(candidate.blockingClass, mode).toBe("policy-excluded");
            expect(candidate.reference, mode).toBe("bundled-source");
            expect(candidate.targetedContext?.blocker, mode).toBe("bundled-source");
            expect(candidate.detail, mode).toContain("bundled with this version of AXM");

            const operationResult = yield* UpdateExtensions.previewOrApply(
              candidate,
              execution,
            ).pipe(Effect.map((result) => result.operationResult));

            expect(deriveOperationOutcome(operationResult), mode).toBe("blocked");
            expect(operationResult.blocking, mode).toMatchObject({
              class: "policy-excluded",
              reference: "bundled-source",
              subject: AXM_SKILL,
            });
            expect(operationResult.units, mode).toEqual([]);
            // The unchanged-state ledger, after each mode: settings, the
            // lockfile, canonical content and the agent projection all stand.
            expect(workspace.snapshot(), mode).toEqual(before);
          }
        }).pipe(Effect.provide(bundledAxmSkillAsset())),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
