import {
  kernelFailureToStepFailure,
  buildReconciliationClosure,
  type InstallStepRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import * as fs from "node:fs";
import * as path from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  StepFailure,
  type JobStepResult,
  type PlannedJobStep,
  installRefused,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  prepareExecutionCandidate,
  resolveExecutionCandidate,
} from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { protectWorkspacePath, recordFootprint } from "@agentxm/workspace-kernel/settlement";

import { makeLifecycleFixture, type LifecycleFixture } from "../../testing.js";
import { makeWorkspaceUpdatePlan } from "../configured.js";

/**
 * Register a target with the enclosing transition before writing it, the way
 * every workspace writer does, so the transaction can restore it.
 */
const protectedWrite = (target: string, contents: string): Effect.Effect<void, StepFailure> =>
  protectWorkspacePath(target).pipe(
    Effect.mapError(
      (cause) =>
        new StepFailure({
          category: "internal",
          detail: `Could not protect ${target} before writing it`,
          cause,
        }),
    ),
    Effect.flatMap(() =>
      Effect.sync(() => {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, contents);
      }),
    ),
    Effect.andThen(recordFootprint({ path: target, change: "modified" })),
  );

describe("atomic pack graph transition", () => {
  let workspace: LifecycleFixture;

  beforeEach(() => {
    workspace = makeLifecycleFixture({ settings: { owner: "@test", agents: [] } });
  });

  afterEach(() => {
    workspace.cleanup();
  });

  /** The workspace, its transaction scope, and the platform, over the temp root. */
  const provide = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    workspace.provide(effect).pipe(Effect.provide(NodeServices.layer));

  it.effect("rolls back the complete graph when every possible member position fails", () =>
    provide(
      Effect.gen(function* () {
        const targets = ["pack", "skill", "command"].map((name) =>
          path.join(workspace.root, "agent_extensions", name, "content.txt"),
        );

        for (const failAt of targets.keys()) {
          for (const target of targets) {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, "before\n");
          }

          const childSteps: ReadonlyArray<PlannedJobStep<InstallStepRequirements>> = targets.map(
            (target, index) => ({
              readiness: "ready",
              proposal: "updated",
              label: `member-${String(index)}`,
              run: protectedWrite(target, `after-${String(index)}\n`).pipe(
                Effect.map(() =>
                  index === failAt
                    ? ({
                        result: "error",
                        message: `injected failure at ${String(index)}`,
                        error: new StepFailure({
                          category: "internal",
                          detail: `injected failure at ${String(index)}`,
                        }),
                      } satisfies JobStepResult)
                    : ({
                        result: "success",
                        disposition: "committed",
                        message: `updated member ${String(index)}`,
                      } satisfies JobStepResult),
                ),
              ),
            }),
          );
          const graphStep = yield* buildReconciliationClosure({
            toStepFailure: kernelFailureToStepFailure,
            label: "@test/packs/atomic",
            message: "updated atomic pack graph",
            artifact: {
              path: "pack graph",
              scope: "project",
              change: "updated",
            },
            children: childSteps.map((step) => ({ step, coverage: "ineligible" as const })),
            validate: Effect.void,
          });
          if (graphStep.readiness === "error") {
            return yield* installRefused({
              category: "internal",
              detail: graphStep.errorMessage,
            });
          }

          const error = yield* Effect.flip(graphStep.run);
          expect(error.detail).toBe(`injected failure at ${String(failAt)}`);
          for (const target of targets) {
            expect(fs.readFileSync(target, "utf8")).toBe("before\n");
          }
        }
      }),
    ),
  );

  it.effect("isolates a failed Pack closure from an independent successful update", () =>
    provide(
      Effect.gen(function* () {
        const failedTarget = path.join(workspace.root, "agent_extensions", "failed", "content.txt");
        const healthyTarget = path.join(
          workspace.root,
          "agent_extensions",
          "healthy",
          "content.txt",
        );
        for (const target of [failedTarget, healthyTarget]) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, "before\n");
        }

        const makeClosure = (
          label: string,
          target: string,
          validate: Effect.Effect<void, OperationRefused>,
        ) =>
          buildReconciliationClosure({
            toStepFailure: kernelFailureToStepFailure,
            label,
            message: `Updated ${label}`,
            artifact: { path: target, scope: "project", change: "updated" },
            children: [
              {
                coverage: "ineligible",
                step: {
                  readiness: "ready",
                  proposal: "updated",
                  label: `${label} member`,
                  run: protectedWrite(target, "after\n").pipe(
                    Effect.map(
                      () =>
                        ({
                          result: "success",
                          disposition: "committed",
                          message: `Updated ${label} member`,
                        }) satisfies JobStepResult,
                    ),
                  ),
                },
              },
            ],
            validate,
          });

        const failed = yield* makeClosure(
          "@test/packs/failed",
          failedTarget,
          Effect.fail(
            installRefused({
              category: "internal",
              detail:
                "Pack graph closure @test/packs/failed failed its desired-state predicate: expected activation disabled; observed activation enabled",
            }),
          ),
        );
        const healthy = yield* makeClosure("@test/packs/healthy", healthyTarget, Effect.void);
        const plan = makeWorkspaceUpdatePlan(
          "Update configured extensions",
          Option.none(),
          [failed, healthy],
          Option.none(),
          undefined,
        );

        const candidate = yield* prepareExecutionCandidate(plan);
        const resolution = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution);
        expect(resolution.units.map(({ id, state }) => ({ id, state }))).toEqual([
          { id: "@test/packs/failed", state: "failed" },
          { id: "@test/packs/healthy", state: "committed" },
        ]);
        expect(fs.readFileSync(failedTarget, "utf8")).toBe("before\n");
        expect(fs.readFileSync(healthyTarget, "utf8")).toBe("after\n");
      }),
    ),
  );
});
