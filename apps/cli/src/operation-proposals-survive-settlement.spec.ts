import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  executedUnits,
  makeOperationResolution,
  plannedUnits,
  type Plan,
} from "@agentxm/workspace-kernel/operations";
import { applyPlan } from "@agentxm/workspace-kernel/planning";
import {
  operationResolutionSummary,
  PlanResolutionResultSchema,
  toPlanResolutionResult,
} from "./operation-output.js";

export const specification = defineSpecification({
  requirement: "cli/operation-proposals-survive-settlement",
  title: "Automation can compare a candidate with the work it settled",
  statement:
    "A plan result shall preserve each unit's reviewed proposal through settlement, count only affirmative proposals as changes in preview, and report only surviving commits as applied in both the machine result and completion telemetry.",
  class: "functional",
  role: "interface",
  goals: ["machine-automation", "safe-repetition"],
  boundary: "memory",
  boundaryRationale:
    "The plan executor runs instrumented steps and the machine and telemetry adapters consume its actual result without a terminal or filesystem.",
  methods: ["contract"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const resolution = (mode: "preview" | "apply", units: ReturnType<typeof plannedUnits>) =>
  makeOperationResolution({
    name: "Reconcile",
    description: Option.none(),
    mode,
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units,
  });

describe("Proposal and settlement", () => {
  it.effect("separates readiness, proposed writes, exclusions and an observed no-op", () =>
    Effect.gen(function* () {
      let writes = 0;
      const installed = { path: "review", scope: "project", change: "created" } as const;
      const plan: Plan = {
        _tag: "Plan",
        name: "Reconcile",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "ready",
                label: "install",
                artifact: installed,
                run: Effect.sync(() => {
                  writes++;
                  return { result: "success", message: "Installed", artifact: installed } as const;
                }),
              },
              {
                readiness: "ready",
                label: "kept",
                proposal: "unchanged",
                run: Effect.succeed({
                  result: "success",
                  message: "Resolution unchanged",
                  disposition: "unchanged",
                }),
              },
              {
                readiness: "ready",
                label: "inline",
                proposal: "not-applicable",
                run: Effect.succeed({
                  result: "success",
                  message: "Inline configuration",
                  disposition: "skipped",
                }),
              },
              {
                readiness: "ready",
                label: "check",
                proposal: "unknown",
                run: Effect.succeed({
                  result: "success",
                  message: "Already present",
                  disposition: "unchanged",
                }),
              },
              {
                readiness: "ready",
                label: "repair",
                proposal: "updated",
                run: Effect.succeed({
                  result: "success",
                  message: "Another member repaired the shared output",
                  disposition: "unchanged",
                }),
              },
            ],
          },
        ],
      };
      const preview = resolution("preview", plannedUnits(plan.jobs));
      const before = toPlanResolutionResult(preview);
      expect(Schema.is(PlanResolutionResultSchema)(before)).toBe(true);
      expect(before.counts).toMatchObject({ total: 5, ready: 5, committed: 0 });
      expect(before.proposalCounts).toEqual({
        created: 1,
        updated: 1,
        removed: 0,
        unchanged: 1,
        skipped: 0,
        notApplicable: 1,
        unknown: 1,
        changing: 2,
      });
      expect(operationResolutionSummary(preview)).toEqual({ outcome: "previewed" });
      const mixed = toPlanResolutionResult(
        resolution("preview", [
          ...preview.units,
          { id: "a", label: "a", state: "failed", proposal: "updated" },
          { id: "b", label: "b", state: "blocked", proposal: "created" },
        ]),
      );
      expect(mixed.counts).toMatchObject({ total: 7, ready: 5, failed: 1, blocked: 1 });
      expect(mixed.proposalCounts).toEqual(before.proposalCounts);
      expect(writes).toBe(0);
      const executed = yield* applyPlan(plan);
      const applied = resolution("apply", executedUnits(executed));
      const after = toPlanResolutionResult(applied);
      expect(Schema.is(PlanResolutionResultSchema)(after)).toBe(true);
      expect(writes).toBe(1);
      expect(after.units.map(({ id, proposal }) => [id, proposal])).toEqual(
        before.units.map(({ id, proposal }) => [id, proposal]),
      );
      expect(after.units.find(({ id }) => id === "repair")).toMatchObject({
        state: "unchanged",
        proposal: "updated",
        message: "Another member repaired the shared output",
      });
      expect(after.counts).toMatchObject({
        total: 5,
        ready: 0,
        committed: 1,
        unchanged: 3,
        skipped: 1,
      });
      expect(operationResolutionSummary(applied)).toEqual({ outcome: "applied", appliedCount: 1 });
      const restored = resolution("apply", executedUnits(executed, { restored: true }));
      expect(toPlanResolutionResult(restored).counts).toMatchObject({
        committed: 0,
        rolledBack: 1,
        unchanged: 3,
        skipped: 1,
      });
      expect(operationResolutionSummary(restored)).toEqual({ outcome: "failed" });
    }),
  );
});
