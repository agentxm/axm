import { NativePlatformTest } from "../../locations/testing.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { makeSpecContext, makeSpecWorkspace } from "./__tests__/plan-spec-support.js";
import {
  countUnitStates,
  deriveOperationOutcome,
  type Plan,
  requestedPlanExecution,
} from "../../operations/index.js";
import { promptablePlanExecution } from "./plan-execution-fixtures.js";
import { prepareExecutionCandidate, resolveExecutionCandidate } from "../index.js";

/** A plan carrying the risk a person is asked to confirm before it applies. */
const replacesWorkspaceAuthority = (onRun: () => void): Plan => ({
  _tag: "Plan",
  name: "Demote @acme/skills/review",
  description: Option.some("Replace the workspace-authored extension with @acme/skills/review"),
  riskConditions: [
    {
      level: "confirmable",
      id: "replace-workspace-authority",
      detail: "The workspace-authored extension is replaced by the selected source",
    },
  ],
  jobs: [
    {
      concurrency: 1,
      steps: [
        {
          proposal: "updated" as const,
          readiness: "ready",
          key: "skill:review",
          label: "review",
          run: Effect.sync(() => {
            onRun();
            return { disposition: "committed" as const, result: "success", message: "demoted" };
          }),
        },
      ],
    },
  ],
});

const recovery = { command: ["demote"], arguments: [] };

describe("Preview and advance approval", () => {
  it.effect("previews the candidate an apply would use, asking for nothing", () =>
    Effect.gen(function* () {
      const workspace = yield* makeSpecWorkspace("axm-preview-approval-");
      const services = makeSpecContext(workspace.workspaceDir, { confirmationAvailable: true });
      let applied = 0;

      const candidate = yield* prepareExecutionCandidate(
        replacesWorkspaceAuthority(() => (applied += 1)),
      ).pipe(Effect.provide(services.layer));
      const previewed = yield* resolveExecutionCandidate(
        candidate,
        requestedPlanExecution({ intent: { preview: true, yes: false }, recovery }),
      ).pipe(Effect.provide(services.layer));

      expect(deriveOperationOutcome(previewed)).toBe("previewed");
      expect(previewed.candidateId).toBe(candidate.id);
      expect(previewed.riskConditions?.[0]?.id).toBe("replace-workspace-authority");
      expect(applied).toBe(0);
      // A prompt was available and was not opened, so no approval was spent.
      expect(services.interaction.state.confirmApplyChangesCalls).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "renders one candidate whether or not advance approval accompanies the request, spending neither",
    () =>
      Effect.gen(function* () {
        const workspace = yield* makeSpecWorkspace("axm-preview-approval-parity-");
        const services = makeSpecContext(workspace.workspaceDir, { confirmationAvailable: true });
        let applied = 0;

        // One prepared candidate, resolved under two requests that differ only
        // in the advance approval the person supplied.
        const candidate = yield* prepareExecutionCandidate(
          replacesWorkspaceAuthority(() => (applied += 1)),
        ).pipe(Effect.provide(services.layer));
        const previewUnder = (yes: boolean) =>
          resolveExecutionCandidate(
            candidate,
            requestedPlanExecution({ intent: { preview: true, yes }, recovery }),
          ).pipe(Effect.provide(services.layer));

        const withoutApproval = yield* previewUnder(false);
        const withApproval = yield* previewUnder(true);

        expect(deriveOperationOutcome(withoutApproval)).toBe("previewed");
        expect(deriveOperationOutcome(withApproval)).toBe(deriveOperationOutcome(withoutApproval));
        expect(withApproval.name).toBe(withoutApproval.name);
        expect(withApproval.mode).toBe("preview");
        expect(withApproval.candidateId).toBe(withoutApproval.candidateId);
        expect(withApproval.units).toEqual(withoutApproval.units);
        expect(countUnitStates(withApproval.units)).toEqual(countUnitStates(withoutApproval.units));
        expect(withApproval.riskConditions).toEqual(withoutApproval.riskConditions);
        expect(withApproval.riskConditions?.[0]?.id).toBe("replace-workspace-authority");
        // Neither preview ran the step, and neither opened the prompt that was
        // available: the approval the second request carried was not spent.
        expect(applied).toBe(0);
        expect(services.interaction.state.confirmApplyChangesCalls).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("an unattended apply after a preview still stops as approval required", () =>
    Effect.gen(function* () {
      const workspace = yield* makeSpecWorkspace("axm-preview-approval-apply-");
      const services = makeSpecContext(workspace.workspaceDir, { confirmationAvailable: false });
      let applied = 0;

      const candidate = yield* prepareExecutionCandidate(
        replacesWorkspaceAuthority(() => (applied += 1)),
      ).pipe(Effect.provide(services.layer));
      yield* resolveExecutionCandidate(
        candidate,
        requestedPlanExecution({ intent: { preview: true, yes: false }, recovery }),
      ).pipe(Effect.provide(services.layer));
      const resolution = yield* resolveExecutionCandidate(
        candidate,
        promptablePlanExecution(recovery),
      ).pipe(Effect.provide(services.layer));

      expect(deriveOperationOutcome(resolution)).toBe("blocked");
      expect(resolution.blocking?.class).toBe("approval-required");
      expect(resolution.units.every((unit) => unit.state !== "committed")).toBe(true);
      expect(applied).toBe(0);
      // No prompt could open, so nothing was asked and nothing was consumed.
      expect(services.interaction.state.confirmApplyChangesCalls).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
