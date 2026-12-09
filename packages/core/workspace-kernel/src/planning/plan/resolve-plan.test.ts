import type { PlanSourcesService } from "./plan-sources.js";
import type { NativeEntryRemoval } from "../../locations/index.js";
import { NativePlatformTest } from "../../locations/testing.js";
import {
  MAX_OPERATION_SCRATCH_BYTES,
  OperationScratchBudget,
  makeOperationScratchBudget,
} from "../../acquisition/index.js";
import { WorkspaceTransactionScopeLive } from "../../settlement/live.js";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as FileSystem from "effect/FileSystem";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as PlatformError from "effect/PlatformError";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";

import {
  OperationJournal,
  makeOperationJournal,
  type Plan,
  type PlannedJobStep,
  type ConfiguredAgentOperation,
  type PlanExecution,
  StepFailure,
  deriveOperationOutcome,
} from "../../operations/index.js";
import { preapprovedPlanExecution } from "./plan-execution-fixtures.js";
import {
  FootprintRecorder,
  WorkspaceTransactionScope,
  makeFootprintRecorder,
  protectWorkspacePath,
  recordFootprint,
} from "../../settlement/index.js";
import { WorkspaceTransactionScopeTest } from "../../settlement/testing.js";
import { PlanSourcesTest, ResolvePlanInteractionTest } from "../testing.js";
import {
  ConfiguredAgentOutcomesProviderTest,
  WorkspaceReadTest,
} from "../../workspace-state/testing.js";
import {
  ConfiguredAgentOutcomesProvider,
  ConfiguredAgentOutcomesUnavailable,
  workspaceTransactionFailureToStepFailure,
} from "../../workspace-state/index.js";

import {
  type ExecutionCandidate,
  isExecutionCandidateFresh,
  makeExecutionCandidate,
} from "./execution-candidate.js";
import { prepareExecutionCandidate, resolveExecutionCandidate } from "../index.js";
import { WorkspaceRecordsEmpty } from "./__tests__/plan-spec-support.js";
import { SourceNotResolvable } from "../../sources/index.js";

/**
 * Prepare and resolve in one call.
 *
 * Production settles a candidate through its feature's application API and
 * resolves that same candidate, so no source module composes both halves.
 * These cases are about the two halves together, so the composition lives
 * here, in the suite that exercises it.
 */
const previewOrApply = <Requirements, Output>(
  plan: Plan<Requirements, Output>,
  options: {
    readonly execution: PlanExecution;
    readonly configuredAgentOperations?: ReadonlyArray<ConfiguredAgentOperation>;
    readonly beforeApply?: (
      candidate: ExecutionCandidate<Requirements, Output>,
    ) => Effect.Effect<void, StepFailure, Requirements>;
  },
) =>
  prepareExecutionCandidate(plan, {
    ...(options.configuredAgentOperations === undefined
      ? {}
      : { configuredAgentOperations: options.configuredAgentOperations }),
  }).pipe(
    Effect.flatMap((candidate) =>
      resolveExecutionCandidate(
        candidate,
        options.execution,
        options.beforeApply === undefined ? undefined : { beforeApply: options.beforeApply },
      ),
    ),
  );

/** The workspace's transaction paths beside its runtime directory. */
const transactionPaths = (path: Path.Path, workspaceDir: string) => ({
  workspaceDir,
  settingsPath: path.join(path.dirname(workspaceDir), "axm.json"),
  lockPath: path.join(path.dirname(workspaceDir), "axm.lock"),
});

/** The production scope — process lock on disk — for one workspace directory. */
const productionScope = (workspaceDir: string) =>
  Layer.unwrap(
    Effect.map(Path.Path, (path) =>
      WorkspaceTransactionScopeLive(transactionPaths(path, workspaceDir)),
    ),
  );

/**
 * A memory-admission scope over a scoped temporary directory, so a unit test
 * with a mocked workspace never creates lock files or state directories
 * beside a literal path.
 */
const isolatedScope = Layer.unwrap(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-resolve-plan-" });
    return WorkspaceTransactionScopeTest(transactionPaths(path, path.join(directory, ".axm")));
  }),
);

const makeTestContext = (
  baseDir = "/tmp/axm-preview",
  scope: Layer.Layer<
    WorkspaceTransactionScope,
    PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path | NativeEntryRemoval
  > = isolatedScope,
) => ({
  layer: Layer.mergeAll(
    WorkspaceReadTest({
      baseDir,
      runtimeDir: `${baseDir}/.axm`,
      settings: { agents: ["claude-code"] },
    }),
    WorkspaceRecordsEmpty,
    ResolvePlanInteractionTest().layer,
    PlanSourcesTest(),
    ConfiguredAgentOutcomesProviderTest,
    Layer.effect(OperationJournal, makeOperationJournal),
    Layer.effect(FootprintRecorder, makeFootprintRecorder),
    scope,
  ).pipe(Layer.provideMerge(NativePlatformTest)),
});

describe("previewOrApply", () => {
  it.effect("releases failed acquisition scratch and commits an independent source", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const failedName = decodeExtensionNameSync("broken");
      const healthyName = decodeExtensionNameSync("healthy");
      const failedRef: SkillExtensionRef = {
        type: "skill",
        refType: "local",
        name: failedName,
        skill: { name: failedName, description: Option.none(), metadata: Option.none() },
        source: { type: "local", path: "/broken" },
        location: "file:///broken",
      };
      const healthyRef: SkillExtensionRef = {
        type: "skill",
        refType: "local",
        name: healthyName,
        skill: { name: healthyName, description: Option.none(), metadata: Option.none() },
        source: { type: "local", path: "/healthy" },
        location: "file:///healthy",
      };
      let failedScratch = "";
      let healthyScratch = "";
      let failedApplied = false;
      let healthyApplied = false;
      const providers = {
        withAccess: () => Effect.die(new Error("unexpected Registry exposure")),
        acquire: (ref) =>
          Effect.gen(function* () {
            if (ref.name === failedName) {
              failedScratch = yield* Effect.acquireRelease(
                fs
                  .makeTempDirectory({ prefix: "axm-failed-acquisition-" })
                  .pipe(
                    Effect.mapError(
                      (cause) =>
                        new SourceNotResolvable({ category: "network", detail: "scratch", cause }),
                    ),
                  ),
                (directory) =>
                  fs.remove(directory, { recursive: true, force: true }).pipe(Effect.ignore),
              );
              yield* fs
                .writeFileString(`${failedScratch}/SKILL.md`, "failed source")
                .pipe(
                  Effect.mapError(
                    (cause) =>
                      new SourceNotResolvable({ category: "network", detail: "write", cause }),
                  ),
                );
              return yield* new SourceNotResolvable({
                category: "validation",
                detail: "Source verification failed",
              });
            }
            healthyScratch = yield* Effect.acquireRelease(
              fs
                .makeTempDirectory({ prefix: "axm-healthy-acquisition-" })
                .pipe(
                  Effect.mapError(
                    (cause) =>
                      new SourceNotResolvable({ category: "network", detail: "scratch", cause }),
                  ),
                ),
              (directory) =>
                fs.remove(directory, { recursive: true, force: true }).pipe(Effect.ignore),
            );
            yield* fs
              .writeFileString(`${healthyScratch}/SKILL.md`, "healthy source")
              .pipe(
                Effect.mapError(
                  (cause) =>
                    new SourceNotResolvable({ category: "network", detail: "write", cause }),
                ),
              );
            return { directory: healthyScratch };
          }),
      } satisfies PlanSourcesService;
      const plan: Plan = {
        _tag: "Plan",
        name: "Install sources",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            executionPolicy: "best-effort",
            steps: [
              {
                readiness: "ready",
                key: "skill:broken",
                label: "broken",
                acquisitionRefs: [failedRef],
                run: Effect.sync(() => {
                  failedApplied = true;
                  return { result: "success" as const, message: "installed" };
                }),
              },
              {
                readiness: "ready",
                key: "skill:healthy",
                label: "healthy",
                acquisitionRefs: [healthyRef],
                run: Effect.sync(() => {
                  healthyApplied = true;
                  return { result: "success" as const, message: "installed" };
                }),
              },
            ],
          },
        ],
      };
      const scratch = yield* makeOperationScratchBudget(MAX_OPERATION_SCRATCH_BYTES);
      const context = makeTestContext();
      const result = yield* previewOrApply(plan, { execution: preapprovedPlanExecution }).pipe(
        Effect.provide(Layer.merge(context.layer, PlanSourcesTest(providers))),
        Effect.provideService(OperationScratchBudget, scratch),
      );

      expect(failedApplied).toBe(false);
      expect(healthyApplied).toBe(true);
      expect(deriveOperationOutcome(result)).toBe("partial");
      expect(result.units.map((unit) => unit.state)).toEqual(["failed", "committed"]);
      expect(yield* fs.exists(failedScratch)).toBe(false);
      expect(yield* fs.exists(healthyScratch)).toBe(false);
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a source before fetching when operation scratch is exhausted", () =>
    Effect.gen(function* () {
      const name = decodeExtensionNameSync("example");
      const ref: SkillExtensionRef = {
        type: "skill",
        refType: "local",
        name,
        skill: { name, description: Option.none(), metadata: Option.none() },
        source: { type: "local", path: "/source" },
        location: "file:///source/example",
      };
      let acquisitions = 0;
      let applied = false;
      const providers = {
        withAccess: () => Effect.die(new Error("unexpected Registry exposure")),
        acquire: () =>
          Effect.sync(() => {
            acquisitions += 1;
            return { directory: "/unreachable" };
          }),
      } satisfies PlanSourcesService;
      const plan: Plan = {
        _tag: "Plan",
        name: "Install source",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "ready",
                key: "skill:example",
                label: "example",
                acquisitionRefs: [ref],
                run: Effect.sync(() => {
                  applied = true;
                  return { result: "success" as const, message: "installed" };
                }),
              },
            ],
          },
        ],
      };
      const scratch = yield* makeOperationScratchBudget(1);
      const context = makeTestContext();
      const result = yield* previewOrApply(plan, { execution: preapprovedPlanExecution }).pipe(
        Effect.provide(Layer.merge(context.layer, PlanSourcesTest(providers))),
        Effect.provideService(OperationScratchBudget, scratch),
      );

      expect(acquisitions).toBe(0);
      expect(applied).toBe(false);
      expect(deriveOperationOutcome(result)).toBe("failed");
      expect(result.units[0]?.error?.category).toBe("quota");
    }),
  );

  it.effect("fails an applied mutation when required agent projection readback is missing", () => {
    const context = makeTestContext();
    const plan: Plan = {
      _tag: "Plan",
      name: "Install skill",
      description: Option.none(),
      jobs: [
        {
          concurrency: 1,
          steps: [
            {
              readiness: "ready",
              label: "code-review",
              run: Effect.succeed({ result: "success", message: "installed" }),
            },
          ],
        },
      ],
    };

    return Effect.gen(function* () {
      const result = yield* previewOrApply(plan, {
        execution: preapprovedPlanExecution,
        configuredAgentOperations: [
          { extensionType: "skill", name: "code-review", plannedState: "enabled" },
        ],
      });

      // The settled closure's commit stands; the missing projection readback
      // is a truthful partial outcome, and the next sync converges it.
      expect(deriveOperationOutcome(result)).toBe("partial");
      expect(result.units.map((unit) => unit.state)).toEqual(["committed"]);
    }).pipe(Effect.provide(context.layer));
  });

  it.effect("blocks a step whose current native observation is unavailable", () => {
    const context = makeTestContext();
    const plan: Plan = {
      _tag: "Plan",
      name: "Install rule",
      description: Option.none(),
      jobs: [
        {
          concurrency: 1,
          steps: [
            {
              readiness: "ready",
              key: "rule:review",
              label: "review",
              run: Effect.succeed({ result: "success", message: "installed" }),
            },
          ],
        },
      ],
    };
    return Effect.gen(function* () {
      const candidate = yield* prepareExecutionCandidate(plan, {
        configuredAgentOperations: [
          { extensionType: "rule", name: "review", plannedState: "enabled" },
        ],
      }).pipe(
        Effect.provideService(ConfiguredAgentOutcomesProvider, {
          byExtensionType: {
            rule: () =>
              Effect.fail(
                new ConfiguredAgentOutcomesUnavailable({
                  category: "conflict",
                  detail: "The current source has no accepted resolution",
                }),
              ),
          },
        }),
      );
      expect(candidate.plan.jobs[0]?.steps[0]).toMatchObject({
        readiness: "error",
        agentOutcomes: [{ outcome: "blocked", reasonCode: "native-observation-unavailable" }],
      });
    }).pipe(Effect.provide(context.layer));
  });

  it.effect(
    "projects an operation's outcomes onto a settled step without a key only when the step names it as its subject",
    () => {
      const context = makeTestContext();
      const settledPack = (name: string, subject: boolean): PlannedJobStep => ({
        readiness: "ready",
        label: `@acme/packs/${name}`,
        settled: { ...(subject ? { subject: { type: "pack", name } } : {}), members: [] },
        run: Effect.succeed({ result: "success", message: "unchanged" }),
      });
      const plan: Plan = {
        _tag: "Plan",
        name: "Update packs",
        description: Option.none(),
        jobs: [{ concurrency: 1, steps: [settledPack("alpha", true), settledPack("beta", false)] }],
      };
      return Effect.gen(function* () {
        const candidate = yield* prepareExecutionCandidate(plan, {
          configuredAgentOperations: [
            { extensionType: "pack", name: "alpha", plannedState: "enabled" },
            { extensionType: "pack", name: "beta", plannedState: "enabled" },
          ],
        });
        expect(candidate.plan.jobs[0]?.steps.map((step) => step.agentOutcomes)).toEqual([
          [
            expect.objectContaining({
              extensionType: "pack",
              name: "alpha",
              agentId: "claude-code",
              reasonCode: "container-owned",
            }),
          ],
          [],
        ]);
      }).pipe(Effect.provide(context.layer));
    },
  );

  it.effect("a fail-fast job with a readiness error applies none of its ready steps", () => {
    let appliedCount = 0;
    const context = makeTestContext();
    const plan: Plan = {
      _tag: "Plan",
      name: "Install skills",
      description: Option.none(),
      jobs: [
        {
          concurrency: 1,
          executionPolicy: "fail-fast",
          steps: [
            {
              readiness: "ready",
              label: "safe-looking",
              run: Effect.sync(() => {
                appliedCount += 1;
                return { result: "success" as const, message: "installed" };
              }),
            },
            {
              readiness: "error",
              label: "invalid",
              errorMessage: "source is invalid",
            },
          ],
        },
      ],
    };

    return Effect.gen(function* () {
      const result = yield* previewOrApply(plan, {
        execution: preapprovedPlanExecution,
      });

      expect(deriveOperationOutcome(result)).toBe("blocked");
      expect(result.units.map((unit) => unit.state)).toEqual(["ready", "blocked"]);
      expect(appliedCount).toBe(0);
    }).pipe(Effect.provide(context.layer));
  });

  it.effect("fingerprints nested link text and executable modes without following cycles", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-candidate-links-" });
      const payload = path.join(directory, "payload");
      yield* fs.makeDirectory(payload);
      const script = path.join(payload, "run.sh");
      const link = path.join(payload, "cycle");
      yield* fs.writeFileString(script, "#!/bin/sh\n");
      yield* fs.chmod(script, 0o644);
      yield* fs.symlink(".", link);
      const plan: Plan = {
        _tag: "Plan",
        name: "Observe retained payload",
        description: Option.none(),
        materialPaths: [payload],
        jobs: [{ concurrency: 1, steps: [] }],
      };
      const paths = {
        settingsPath: path.join(directory, "axm.json"),
        lockPath: path.join(directory, "axm.lock"),
        baseDir: directory,
      };
      const original = yield* makeExecutionCandidate(plan, paths);
      expect(yield* isExecutionCandidateFresh(original)).toBe(true);
      yield* fs.chmod(script, 0o755);
      expect(yield* isExecutionCandidateFresh(original)).toBe(false);
      const executable = yield* makeExecutionCandidate(plan, paths);
      yield* fs.remove(link);
      yield* fs.symlink("run.sh", link);
      expect(yield* isExecutionCandidateFresh(executable)).toBe(false);
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "invalidates a candidate when a missing input appears or a directory gains a member",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-candidate-inputs-" });
        const members = path.join(directory, "members");
        const missing = path.join(directory, "missing.json");
        yield* fs.makeDirectory(members);
        const plan: Plan = {
          _tag: "Plan",
          name: "Observe workspace inputs",
          description: Option.none(),
          materialPaths: [members, missing],
          jobs: [{ concurrency: 1, steps: [] }],
        };
        const paths = {
          settingsPath: path.join(directory, "axm.json"),
          lockPath: path.join(directory, "axm.lock"),
          baseDir: directory,
        };

        const beforeMissing = yield* makeExecutionCandidate(plan, paths);
        yield* fs.writeFileString(missing, "{}");
        expect(yield* isExecutionCandidateFresh(beforeMissing)).toBe(false);

        const beforeMember = yield* makeExecutionCandidate(plan, paths);
        yield* fs.writeFileString(path.join(members, "added.txt"), "new member");
        expect(yield* isExecutionCandidateFresh(beforeMember)).toBe(false);
      }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect("C-02: revalidates material after a delayed pre-apply gate", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-post-auth-" });
      const material = `${directory}/manifest.json`;
      yield* fs.writeFileString(material, "authorized");
      let appliedCount = 0;
      const context = makeTestContext(directory);
      const plan: Plan = {
        _tag: "Plan",
        name: "Publish package",
        description: Option.none(),
        materialPaths: [material],
        executionCapabilities: { rollback: "non-rollbackable" },
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "ready",
                label: "publish",
                run: Effect.sync(() => {
                  appliedCount += 1;
                  return { result: "success" as const, message: "published" };
                }),
              },
            ],
          },
        ],
      };

      const result = yield* previewOrApply(plan, {
        execution: preapprovedPlanExecution,
        beforeApply: () =>
          fs.writeFileString(material, "changed-after-authorization").pipe(
            Effect.mapError(
              (cause) =>
                new StepFailure({
                  category: "internal",
                  detail: "Failed to mutate test material",
                  cause,
                }),
            ),
          ),
      }).pipe(Effect.provide(context.layer));

      expect(deriveOperationOutcome(result)).toBe("blocked");
      expect(result.blocking?.class).toBe("stale-candidate");
      expect(appliedCount).toBe(0);
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a stale candidate when validation shares paths with an additional check", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-shared-validation-" });
      const material = `${directory}/manifest.json`;
      yield* fs.writeFileString(material, "prepared");
      let appliedCount = 0;
      const context = makeTestContext(directory);
      const plan: Plan = {
        _tag: "Plan",
        name: "Update material",
        description: Option.none(),
        materialPaths: [material],
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "ready",
                label: "material",
                run: Effect.sync(() => {
                  appliedCount += 1;
                  return { result: "success" as const, message: "updated" };
                }),
              },
            ],
          },
        ],
      };

      const candidate = yield* prepareExecutionCandidate(plan).pipe(Effect.provide(context.layer));
      yield* fs.writeFileString(material, "changed-after-prepare");
      const result = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution, {
        additionalFreshness: () => Effect.succeed(true),
        additionalFreshnessMaterialPaths: [material],
      }).pipe(Effect.provide(context.layer));

      expect(deriveOperationOutcome(result)).toBe("blocked");
      expect(result.blocking?.class).toBe("stale-candidate");
      expect(appliedCount).toBe(0);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.live("C-15: interruption mid-apply restores only the in-flight closure", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-closure-int-" });
      const workspaceDir = path.join(directory, ".axm");
      const fileA = path.join(directory, "a.txt");
      const fileB = path.join(directory, "b.txt");
      yield* fs.writeFileString(fileA, "a-original");
      yield* fs.writeFileString(fileB, "b-original");
      const context = makeTestContext(directory, productionScope(workspaceDir));
      const inFlight = yield* Deferred.make<void>();
      const plan: Plan = {
        _tag: "Plan",
        name: "Update extensions",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "ready",
                key: "skill:a",
                label: "a",
                run: protectWorkspacePath(fileA).pipe(
                  Effect.mapError(workspaceTransactionFailureToStepFailure),
                  Effect.andThen(
                    fs.writeFileString(fileA, "a-changed").pipe(
                      Effect.mapError(
                        (cause) =>
                          new StepFailure({
                            category: "internal",
                            detail: "write failed",
                            cause,
                          }),
                      ),
                      Effect.andThen(recordFootprint({ path: fileA, change: "modified" })),
                    ),
                  ),
                  Effect.as({ result: "success" as const, message: "updated" }),
                ),
              },
              {
                readiness: "ready",
                key: "skill:b",
                label: "b",
                run: protectWorkspacePath(fileB).pipe(
                  Effect.mapError(workspaceTransactionFailureToStepFailure),
                  Effect.andThen(
                    fs.writeFileString(fileB, "b-changed").pipe(
                      Effect.mapError(
                        (cause) =>
                          new StepFailure({
                            category: "internal",
                            detail: "write failed",
                            cause,
                          }),
                      ),
                      Effect.andThen(recordFootprint({ path: fileB, change: "modified" })),
                    ),
                  ),
                  Effect.andThen(Deferred.succeed(inFlight, void 0)),
                  Effect.andThen(Effect.never),
                  Effect.as({ result: "success" as const, message: "updated" }),
                ),
              },
            ],
          },
        ],
      };

      const fiber = yield* Effect.forkChild(
        previewOrApply(plan, { execution: preapprovedPlanExecution }).pipe(
          Effect.provide(context.layer),
        ),
      );
      yield* Deferred.await(inFlight);
      yield* Fiber.interrupt(fiber);
      // The settled first closure stands; the in-flight closure was restored.
      expect(yield* fs.readFileString(fileA)).toBe("a-changed");
      expect(yield* fs.readFileString(fileB)).toBe("b-original");
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  // Lock lifetime: the workspace transition is acquired after confirmation,
  // held through revalidation and apply, and released with the resolution.
  it.effect("C-20: acquires the workspace transition for apply and releases it after", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-lock-lifetime-" });
      const workspaceDir = path.join(directory, ".axm");
      yield* fs.makeDirectory(workspaceDir, { recursive: true });
      const lockPath = path.join(workspaceDir, "tmp", "workspace-transition.lock");
      const heldDuringApply: Array<boolean> = [];
      const lockOnDisk: Array<boolean> = [];
      const context = makeTestContext(directory, productionScope(workspaceDir));
      // The step observes the hold through the same scope the apply acquired
      // it with; the plan carries that requirement to the resolution.
      const plan: Plan<WorkspaceTransactionScope> = {
        _tag: "Plan",
        name: "Observe the transition hold",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "ready",
                label: "observe",
                run: Effect.gen(function* () {
                  const scope = yield* WorkspaceTransactionScope;
                  heldDuringApply.push(yield* scope.isHeld);
                  lockOnDisk.push(yield* fs.exists(lockPath).pipe(Effect.orDie));
                  return { result: "success" as const, message: "observed" };
                }),
              },
            ],
          },
        ],
      };

      const { result, heldAfter } = yield* Effect.gen(function* () {
        const result = yield* previewOrApply(plan, { execution: preapprovedPlanExecution });
        const scope = yield* WorkspaceTransactionScope;
        return { result, heldAfter: yield* scope.isHeld };
      }).pipe(Effect.provide(context.layer));

      expect(deriveOperationOutcome(result)).toBe("applied");
      expect(heldDuringApply).toEqual([true]);
      expect(lockOnDisk).toEqual([true]);
      expect(heldAfter).toBe(false);
      expect(yield* fs.exists(lockPath)).toBe(false);
    }).pipe(Effect.provide(NativePlatformTest)),
  );
});
