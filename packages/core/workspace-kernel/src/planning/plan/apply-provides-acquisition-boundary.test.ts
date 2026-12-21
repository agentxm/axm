import { NativePlatformTest } from "../../locations/testing.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";

import { makeSpecContext, makeSpecWorkspace } from "./__tests__/plan-spec-support.js";
import { StepFailure, deriveOperationOutcome, type Plan } from "../../operations/index.js";
import { preapprovedPlanExecution } from "./plan-execution-fixtures.js";
import { prepareExecutionCandidate, resolveExecutionCandidate } from "../index.js";
import { AcquiredContent } from "../../acquisition/index.js";

describe("Acquisition boundary during apply", () => {
  it.effect("provides an empty acquired-content context to a source-free closure", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const workspace = yield* makeSpecWorkspace("axm-unacquired-source-");
      let guarded = false;
      const plan: Plan = {
        _tag: "Plan",
        name: "Install review",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                proposal: "updated" as const,
                readiness: "ready",
                key: "skill:review",
                label: "review",
                run: Effect.serviceOption(AcquiredContent).pipe(
                  Effect.flatMap((acquired) => {
                    guarded = Option.isSome(acquired) && acquired.value.requestedKeys.size === 0;
                    return guarded
                      ? Effect.succeed({
                          disposition: "committed" as const,
                          result: "success" as const,
                          message: "guarded",
                        })
                      : Effect.fail(
                          new StepFailure({
                            category: "internal",
                            detail: "Apply did not provide selected-content context",
                          }),
                        );
                  }),
                ),
              },
            ],
          },
        ],
      };
      const context = makeSpecContext(workspace.workspaceDir);
      const candidate = yield* prepareExecutionCandidate(plan).pipe(Effect.provide(context.layer));
      const result = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution).pipe(
        Effect.provide(context.layer),
      );

      expect(deriveOperationOutcome(result)).toBe("applied");
      expect(result.units[0]?.state).toBe("committed");
      expect(guarded).toBe(true);
      expect(yield* fs.readFileString(workspace.settingsPath)).toBe('{\n  "skills": {}\n}\n');
      expect(yield* fs.readFileString(workspace.lockPath)).toBe("version = 1\n");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
