/**
 * Unit tests for applyPlan.
 *
 * A readiness error anywhere gates the whole plan before any closure runs, a
 * runtime failure blocks every later job, and settlement observations are
 * recorded before an interruptible boundary while a unit's run stays
 * interruptible.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import { at } from "../test-helpers.js";
import { applyPlan } from "./apply-plan.js";
import { StepFailure, type Plan, type PlannedJobStep } from "../../operations/index.js";

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const makeReadyStep = (label: string): PlannedJobStep => ({
  proposal: "updated" as const,
  readiness: "ready",
  label,
  run: Effect.succeed({
    disposition: "committed" as const,
    result: "success",
    message: `Done ${label}`,
  }),
});

const makeErrorStep = (label: string, errorMessage: string): PlannedJobStep => ({
  readiness: "error",
  errorMessage,
  label,
});

const makeFailingReadyStep = (label: string): PlannedJobStep => ({
  proposal: "updated" as const,
  readiness: "ready",
  label,
  run: Effect.fail(
    new StepFailure({
      category: "internal",
      detail: `Failed ${label}`,
    }),
  ),
});

const makePlan = (overrides: Partial<Plan> = {}): Plan => ({
  _tag: "Plan",
  name: "Test plan",
  description: Option.none(),
  jobs: [],
  ...overrides,
});

describe("applyPlan", () => {
  it.effect("fails readiness closed before executing any closure", () =>
    Effect.gen(function* () {
      let appliedCount = 0;
      const executed = yield* applyPlan(
        makePlan({
          jobs: [
            {
              concurrency: 1,
              steps: [
                {
                  proposal: "updated" as const,
                  readiness: "ready",
                  label: "would-mutate",
                  run: Effect.sync(() => {
                    appliedCount += 1;
                    return {
                      disposition: "committed" as const,
                      result: "success" as const,
                      message: "mutated",
                    };
                  }),
                },
              ],
            },
            {
              concurrency: 1,
              steps: [makeErrorStep("blocked", "depends on pack @org/pack")],
            },
          ],
        }),
      );

      const steps = executed.jobs.flatMap((j) => j.steps);
      expect(appliedCount).toBe(0);
      expect(steps).toHaveLength(2);
      expect(steps[0]).toMatchObject({
        label: "would-mutate",
        result: { result: "error", message: "blocked by plan readiness error" },
      });
      expect(steps[1]).toMatchObject({
        label: "blocked",
        result: { result: "error", message: "depends on pack @org/pack" },
      });
    }),
  );

  it.effect("blocks subsequent jobs when a step in earlier job fails at runtime", () =>
    Effect.gen(function* () {
      const executed = yield* applyPlan(
        makePlan({
          jobs: [
            {
              concurrency: 1,
              steps: [makeReadyStep("step-a"), makeFailingReadyStep("step-b")],
            },
            {
              concurrency: 1,
              steps: [makeReadyStep("step-c")],
            },
          ],
        }),
      );

      // Job 1: step-a succeeds, step-b fails
      const job1Steps = at(executed.jobs, 0).steps;
      expect(at(job1Steps, 0)).toMatchObject({
        label: "step-a",
        result: { result: "success" },
      });
      expect(at(job1Steps, 1)).toMatchObject({
        label: "step-b",
        result: { result: "error" },
      });

      // Job 2: step-c is blocked (promoted to error without execution)
      const job2Steps = at(executed.jobs, 1).steps;
      expect(at(job2Steps, 0)).toMatchObject({
        label: "step-c",
        result: { result: "error" },
      });
    }),
  );
});

// -----------------------------------------------------------------------------
// Settlement is recorded before an interruptible boundary
// -----------------------------------------------------------------------------

describe("applyPlan interruption boundaries", () => {
  // Once a unit's run completes, its settlement observation must be recorded
  // before any interruptible boundary: an interrupt arriving with the
  // completion can otherwise erase the only in-memory evidence that the
  // unit's durable effect was committed.
  it.effect("records settlement before an interruptible boundary", () =>
    Effect.gen(function* () {
      const settlementEntered = yield* Deferred.make<void>();
      const finishSettlement = yield* Deferred.make<void>();
      const settled: Array<string> = [];
      const fiber = yield* Effect.forkChild(
        applyPlan(
          makePlan({
            jobs: [{ concurrency: 1, steps: [makeReadyStep("a")] }],
          }),
          {
            // Hold the observation until the controller has requested interruption.
            onStepCompleted: (step) =>
              Deferred.succeed(settlementEntered, void 0).pipe(
                Effect.andThen(Deferred.await(finishSettlement)),
                Effect.andThen(
                  Effect.sync(() => {
                    settled.push(step.label);
                  }),
                ),
              ),
          },
        ),
      );
      yield* Deferred.await(settlementEntered);
      const interrupting = yield* Effect.forkChild(Fiber.interrupt(fiber), {
        startImmediately: true,
      });
      yield* Deferred.succeed(finishSettlement, undefined);
      yield* Fiber.join(interrupting);
      expect(Exit.hasInterrupts(yield* Fiber.await(fiber))).toBe(true);
      expect(settled).toEqual(["a"]);
    }),
  );

  // The settlement mask must stay narrow: a unit's own run remains
  // interruptible, and an interrupt during the run leaves it unsettled.
  it.effect("keeps a unit's run interruptible", () =>
    Effect.gen(function* () {
      const runEntered = yield* Deferred.make<void>();
      const started: Array<string> = [];
      const settled: Array<string> = [];
      const fiber = yield* Effect.forkChild(
        applyPlan(
          makePlan({
            jobs: [
              {
                concurrency: 1,
                steps: [
                  {
                    proposal: "updated" as const,
                    readiness: "ready",
                    label: "parked",
                    run: Deferred.succeed(runEntered, void 0).pipe(Effect.andThen(Effect.never)),
                  },
                ],
              },
            ],
          }),
          {
            onStepStarted: (step) =>
              Effect.sync(() => {
                started.push(step.label);
              }),
            onStepCompleted: (step) =>
              Effect.sync(() => {
                settled.push(step.label);
              }),
          },
        ),
      );
      yield* Deferred.await(runEntered);
      yield* Fiber.interrupt(fiber);
      const exit = yield* Fiber.await(fiber);
      expect(Exit.isSuccess(exit)).toBe(false);
      expect(started).toEqual(["parked"]);
      expect(settled).toEqual([]);
    }),
  );
});
