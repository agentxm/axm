import { createHash } from "node:crypto";
import type { PlanSourcesService } from "./plan-sources.js";
import type { NativeEntryRemoval } from "../../locations/index.js";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../../locations/testing.js";
import { ReadableFileVersions } from "../../locations/index.js";
import {
  MAX_OPERATION_SCRATCH_BYTES,
  OperationScratchBudget,
  makeOperationScratchBudget,
} from "../../acquisition/index.js";
import * as ConfigProvider from "effect/ConfigProvider";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import {
  WorkspaceFileWriteLocksLive,
  WorkspaceTransactionScopeLive,
} from "../../settlement/live.js";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as FileSystem from "effect/FileSystem";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";

import {
  plannedPackageSource,
  OperationJournal,
  makeOperationJournal,
  type Plan,
  type PlannedJobStep,
  type ConfiguredAgentOperation,
  type PlanExecution,
  StepFailure,
  deriveOperationOutcome,
  previewPlanExecution,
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
  WorkspaceStateTest,
} from "../../workspace-state/testing.js";
import {
  ConfiguredAgentOutcomesProvider,
  DesiredStateReader,
  UNCONSTRAINED_DESIRED_NODE,
  prepareWorkspaceRead,
  verifyWorkspaceRead,
  type WorkspaceOperations,
  ConfiguredAgentOutcomesUnavailable,
  workspaceTransactionFailureToStepFailure,
} from "../../workspace-state/index.js";

import {
  type ExecutionCandidate,
  isExecutionCandidateFresh,
  makeExecutionCandidate,
} from "./execution-candidate.js";
import { prepareExecutionCandidate, resolveExecutionCandidate } from "../index.js";
import { verifyConfiguredAgentOutcomes } from "./configured-agent-outcomes.js";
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
                proposal: "updated" as const,
                readiness: "ready",
                key: "skill:broken",
                label: "broken",
                packageSources: [plannedPackageSource(failedRef)],
                run: Effect.sync(() => {
                  failedApplied = true;
                  return {
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "installed",
                  };
                }),
              },
              {
                proposal: "updated" as const,
                readiness: "ready",
                key: "skill:healthy",
                label: "healthy",
                packageSources: [plannedPackageSource(healthyRef)],
                run: Effect.sync(() => {
                  healthyApplied = true;
                  return {
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "installed",
                  };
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
                proposal: "updated" as const,
                readiness: "ready",
                key: "skill:example",
                label: "example",
                packageSources: [plannedPackageSource(ref)],
                run: Effect.sync(() => {
                  applied = true;
                  return {
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "installed",
                  };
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
              proposal: "updated" as const,
              readiness: "ready",
              // Preflight observed the planned unit. Only postflight lacks evidence.
              agentOutcomes: [
                {
                  extensionType: "skill",
                  name: "code-review",
                  agentId: "claude-code",
                  outcome: "projected",
                  reasonCode: "planned-native-unit",
                  reason: "Install the selected Skill",
                },
              ],
              label: "code-review",
              run: Effect.succeed({
                disposition: "committed" as const,
                result: "success",
                message: "installed",
              }),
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

  it.effect("a disabled-only postcondition needs no current desired graph", () =>
    Effect.gen(function* () {
      const plan: Plan = {
        _tag: "Plan",
        name: "Disable skill",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                proposal: "updated" as const,
                readiness: "ready",
                label: "review",
                run: Effect.succeed({
                  disposition: "committed" as const,
                  result: "success",
                  message: "disabled",
                }),
              },
            ],
          },
        ],
      };
      const candidate = yield* prepareExecutionCandidate(plan, {
        configuredAgentOperations: [
          { extensionType: "skill", name: "review", plannedState: "disabled" },
        ],
      });
      let graphReads = 0;
      const desired = yield* DesiredStateReader;
      const result = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution).pipe(
        Effect.provideService(DesiredStateReader, {
          ...desired,
          graph: (options) =>
            Effect.sync(() => {
              graphReads++;
            }).pipe(Effect.andThen(desired.graph(options))),
        }),
      );
      expect(result.units.map((unit) => unit.state)).toEqual(["committed"]);
      expect(graphReads).toBe(0);
    }).pipe(Effect.provide(makeTestContext().layer)),
  );

  it.effect("preview uses sealed membership and apply reads its admitted settings once", () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const root = yield* host.realPath(
        yield* host.makeTempDirectoryScoped({ prefix: "axm-admitted-membership-" }),
      );
      const settingsPath = `${root}/axm.json`;
      const initial = JSON.stringify({ agents: ["claude-code"] });
      const changed = JSON.stringify({ agents: ["cursor"] });
      yield* host.writeFileString(settingsPath, initial);
      const reads: string[] = [];
      const disk = FileSystem.make({
        ...host,
        readFile: (target) =>
          host.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (target === settingsPath) reads.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
      const admittedReads: number[] = [];
      const plan: Plan = {
        _tag: "Plan",
        name: "Disable Skill",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                proposal: "updated" as const,
                label: "review",
                readiness: "ready",
                run: Effect.sync(() => {
                  admittedReads.push(reads.length);
                  return {
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "disabled",
                  };
                }),
              },
            ],
          },
        ],
      };
      yield* Effect.gen(function* () {
        const candidate = yield* prepareExecutionCandidate(plan, {
          configuredAgentOperations: [
            { extensionType: "skill", name: "review", plannedState: "disabled" },
          ],
        });
        reads.length = 0;
        const preview = yield* resolveExecutionCandidate(candidate, previewPlanExecution);
        expect(preview.units[0]?.agentOutcomes?.map((value) => value.agentId)).toEqual([
          "claude-code",
        ]);
        expect(reads).toEqual([]);
        const applied = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution);
        expect(applied.units[0]?.agentOutcomes?.map((value) => value.agentId)).toEqual([
          "claude-code",
        ]);
        expect(admittedReads).toEqual([1]);
        yield* host.writeFileString(settingsPath, changed);
        reads.length = 0;
        const stale = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution);
        expect(stale.blocking?.class).toBe("stale-candidate");
        expect(reads).toEqual([changed]);
        expect(admittedReads).toEqual([1]);
      }).pipe(
        Effect.provide(
          state.pipe(
            Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, disk)),
            Layer.provideMerge(makeTestContext(root).layer),
            Layer.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${root}/home` } }),
              ),
            ),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each(["native", "unversioned", "substituted"] as const)(
    "independently settled units confirm the held candidate documents through the %s port",
    (mode) =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const settings = `${root}/axm.json`;
        const lock = `${root}/axm.lock`;
        const neighbor = `${root}/other`;
        const initial = '{"owner":"@one"}';
        const changed = '{"owner":"@two"}';
        yield* host.writeFileString(settings, '{"owner":"@old"}');
        yield* host.writeFileString(lock, "version = 1\n");
        yield* host.writeFileString(neighbor, "other");
        const reads = new Map<string, number>();
        const disk = FileSystem.make({
          ...host,
          readFile: (file) =>
            Effect.suspend(() => {
              reads.set(file, (reads.get(file) ?? 0) + 1);
              return host.readFile(file);
            }),
        });
        const units = Effect.gen(function* () {
          const values = verifyWorkspaceRead(
            Effect.gen(function* () {
              const fs = yield* FileSystem.FileSystem;
              return {
                settings: yield* fs.readFileString(settings),
                lock: yield* fs.readFileString(lock),
                other: yield* fs.readFileString(neighbor),
              };
            }),
          );
          const counts = () => [settings, lock, neighbor].map((file) => reads.get(file) ?? 0);
          let previous: number[] = [];
          const first = Effect.gen(function* () {
            // A competing writer changes the selected document after admission, before this unit's first request.
            const before = reads.get(settings) ?? 0;
            yield* host.writeFileString(settings, initial);
            expect(yield* values).toEqual({
              settings: initial,
              lock: "version = 1\n",
              other: "other",
            });
            expect(reads.get(settings)).toBe(before + 1);
            previous = counts();
            return {
              disposition: "committed" as const,
              result: "success" as const,
              message: "first unit",
            };
          });
          const second = Effect.gen(function* () {
            expect(yield* values).toEqual({
              settings: initial,
              lock: "version = 1\n",
              other: "other",
            });
            expect(counts()).toEqual(
              previous.map((n, index) => n + (mode === "native" && index < 2 ? 0 : 1)),
            );
            previous = counts();
            const original = yield* host.stat(settings);
            const replacement = `${root}/replacement`;
            yield* host.writeFileString(replacement, changed);
            if (Option.isSome(original.mtime))
              yield* host.utimes(replacement, original.mtime.value, original.mtime.value);
            yield* host.rename(replacement, settings);
            expect(yield* values).toEqual({
              settings: changed,
              lock: "version = 1\n",
              other: "other",
            });
            expect(counts()).toEqual(
              previous.map((n, index) => n + (mode === "native" && index === 1 ? 0 : 1)),
            );
            return {
              disposition: "committed" as const,
              result: "success" as const,
              message: "second unit",
            };
          });
          const plan: Plan<WorkspaceOperations | FileSystem.FileSystem> = {
            _tag: "Plan",
            name: "Update independent units",
            description: Option.none(),
            executionCapabilities: { rollback: "non-rollbackable" },
            jobs: [
              {
                concurrency: 1,
                steps: [first, second].map((run, index) => ({
                  proposal: "updated" as const,
                  readiness: "ready",
                  label: `unit ${String(index)}`,
                  run: run.pipe(
                    Effect.mapError(
                      (cause) =>
                        new StepFailure({
                          category: "internal",
                          detail: "read fixture documents",
                          cause,
                        }),
                    ),
                  ),
                })),
              },
            ],
          };
          const resolved = yield* previewOrApply(plan, { execution: preapprovedPlanExecution });
          expect(resolved.units.map((unit) => unit.state)).toEqual(["committed", "committed"]);
          const afterRelease = counts();
          expect(yield* values).toEqual({
            settings: changed,
            lock: "version = 1\n",
            other: "other",
          });
          expect(counts()).toEqual(afterRelease.map((n) => n + 1));
        });
        const versionPort =
          mode === "native"
            ? NativeReadableFileVersionsTest
            : Layer.succeed(ReadableFileVersions, {
                fileSystem: mode === "substituted" ? host : disk,
                version: () => Effect.succeed(undefined),
              });
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
        yield* units.pipe(
          Effect.provide(
            state.pipe(
              Layer.provideMerge(
                versionPort.pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, disk))),
              ),
              Layer.provideMerge(makeTestContext(root, productionScope(`${root}/.axm`)).layer),
              Layer.provide(
                ConfigProvider.layer(
                  ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${root}/home` } }),
                ),
              ),
            ),
          ),
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "refuses an enabled postcondition when the declaration is disabled and no agents are configured",
    () =>
      Effect.gen(function* () {
        const graph = WorkspaceReadTest({
          baseDir: "/tmp/axm-preview",
          settings: { agents: [] },
          graph: {
            nodes: [
              {
                type: "skill",
                name: "review",
                source: "workspace",
                enabled: false,
                origins: [],
                identity: { authority: "workspace", fqn: "@acme/skills/review" },
                constraint: UNCONSTRAINED_DESIRED_NODE,
              },
            ],
            mcpSourceClosures: [],
            problems: [],
            packMembership: [],
          },
        });
        const applied = {
          _tag: "ExecutedPlan",
          name: "enable",
          description: Option.none(),
          jobs: [],
        } as const;
        const result = yield* verifyConfiguredAgentOutcomes(
          applied,
          undefined,
          [{ extensionType: "skill", name: "review", plannedState: "enabled" }],
          [],
          "project",
          "candidate",
        ).pipe(Effect.flip, Effect.provide(graph));
        expect(result.error).toMatchObject({
          category: "conflict",
          detail: "skill review is disabled in the workspace.",
        });
        expect(result.attemptedExecution.jobs).toEqual([]);
      }).pipe(Effect.provide(makeTestContext().layer)),
  );

  it.effect("a grouped preflight observes only missing selected subjects", () =>
    Effect.gen(function* () {
      const owner = {
        extensionType: "rule",
        name: "review",
        agentId: "claude-code",
        outcome: "projected",
        reasonCode: "planned-native-unit",
        reason: "Owner preflight",
      } as const;
      const plan: Plan = {
        _tag: "Plan",
        name: "Group",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                proposal: "updated" as const,
                label: "A shared package",
                readiness: "ready",
                subjects: [
                  { type: "rule", name: "review" },
                  { type: "mcp-server", name: "office" },
                ],
                agentOutcomes: [owner],
                run: Effect.succeed({
                  disposition: "committed" as const,
                  result: "success",
                  message: "applied",
                }),
              },
            ],
          },
        ],
      };
      const selected: Array<string> = [];
      const candidate = yield* prepareExecutionCandidate(plan, {
        configuredAgentOperations: [
          { extensionType: "rule", name: "review", plannedState: "enabled" },
          { extensionType: "mcp-server", name: "office", plannedState: "enabled" },
        ],
      }).pipe(
        Effect.provideService(ConfiguredAgentOutcomesProvider, {
          byExtensionType: {
            rule: () => Effect.die("A proposed source must not be resolved again"),
            "mcp-server": (request) => {
              selected.push(...request.rows.map(({ name }) => name));
              return Effect.fail(
                new ConfiguredAgentOutcomesUnavailable({
                  category: "conflict",
                  detail: "Cannot observe the selected local connection",
                }),
              );
            },
          },
        }),
      );
      expect(selected).toEqual(["office"]);
      expect(candidate.plan.jobs[0]?.steps[0]).toMatchObject({
        readiness: "error",
        agentOutcomes: [
          owner,
          { name: "office", outcome: "blocked", reasonCode: "native-observation-unavailable" },
        ],
      });
    }).pipe(Effect.provide(makeTestContext().layer)),
  );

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
              proposal: "updated" as const,
              readiness: "ready",
              key: "rule:review",
              label: "review",
              run: Effect.succeed({
                disposition: "committed" as const,
                result: "success",
                message: "installed",
              }),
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
        proposal: "updated" as const,
        readiness: "ready",
        label: `@acme/packs/${name}`,
        ...(subject ? { subjects: [{ type: "pack", name }] } : {}),
        settled: true,
        run: Effect.succeed({
          disposition: "committed" as const,
          result: "success",
          message: "unchanged",
        }),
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

  it.effect("reports a known failure and its recovery while the independent unit proceeds", () =>
    Effect.gen(function* () {
      const failure = new StepFailure({
        category: "network",
        detail: "Registry unavailable",
        retryable: true,
        suggestions: [{ description: "Check the Registry connection" }],
      });
      const candidate = yield* prepareExecutionCandidate({
        _tag: "Plan",
        name: "Update skills",
        description: Option.none(),
        jobs: [
          {
            concurrency: 1,
            executionPolicy: "best-effort",
            steps: [
              {
                proposal: "updated" as const,
                readiness: "ready",
                label: "offline",
                subjects: [{ type: "skill", name: "offline", unavailable: failure }],
                run: Effect.fail(failure),
              },
              {
                proposal: "updated" as const,
                readiness: "ready",
                label: "independent",
                run: Effect.succeed({
                  disposition: "committed" as const,
                  result: "success",
                  message: "updated",
                }),
              },
            ],
          },
        ],
      } satisfies Plan);
      const interaction = ResolvePlanInteractionTest({
        presentPlan: (plan) =>
          Effect.sync(() => {
            expect(plan.units[0]).toMatchObject({ state: "failed", error: failure });
          }),
      });
      const preview = yield* resolveExecutionCandidate(candidate, previewPlanExecution).pipe(
        Effect.provide(interaction.layer),
      );
      const result = yield* resolveExecutionCandidate(candidate, preapprovedPlanExecution);
      for (const resolution of [preview, result]) {
        expect(resolution.units[0]).toMatchObject({
          state: "failed",
          message: expect.stringContaining(failure.detail),
          error: failure,
        });
      }
      expect(result.units[1]?.state).toBe("committed");
      expect(deriveOperationOutcome(result)).toBe("partial");
    }).pipe(Effect.provide(makeTestContext().layer)),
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
              proposal: "updated" as const,
              readiness: "ready",
              label: "safe-looking",
              run: Effect.sync(() => {
                appliedCount += 1;
                return {
                  disposition: "committed" as const,
                  result: "success" as const,
                  message: "installed",
                };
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
      const typed: string[] = [];
      const links: string[] = [];
      const port = FileSystem.make({
        ...fs,
        lstat: (target) =>
          Effect.sync(() => typed.push(target)).pipe(Effect.andThen(fs.lstat(target))),
        readLink: (target) =>
          Effect.sync(() => links.push(target)).pipe(Effect.andThen(fs.readLink(target))),
      });
      const captured = [paths.settingsPath, paths.lockPath, payload, link, script].sort();
      const original = yield* makeExecutionCandidate(plan, paths).pipe(
        Effect.provideService(FileSystem.FileSystem, port),
      );
      expect(typed.splice(0).sort()).toEqual(captured);
      expect(links.splice(0)).toEqual([link]);
      expect(
        yield* isExecutionCandidateFresh(original).pipe(
          Effect.provideService(FileSystem.FileSystem, port),
        ),
      ).toBe(true);
      expect(typed.splice(0).sort()).toEqual(captured);
      expect(links.splice(0)).toEqual([link]);
      yield* fs.chmod(script, 0o755);
      expect(yield* isExecutionCandidateFresh(original)).toBe(false);
      const executable = yield* makeExecutionCandidate(plan, paths);
      yield* fs.remove(link);
      yield* fs.symlink("run.sh", link);
      expect(yield* isExecutionCandidateFresh(executable)).toBe(false);
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a replaced link or unreadable entry without opening the replacement", () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const baseDir = yield* host.makeTempDirectoryScoped();
      const target = `${baseDir}/material`;
      yield* host.symlink("old", target);
      const plan: Plan = {
        _tag: "Plan",
        name: "Review selected material",
        description: Option.none(),
        materialPaths: [target],
        jobs: [],
      };
      const paths = {
        baseDir,
        settingsPath: `${baseDir}/axm.json`,
        lockPath: `${baseDir}/axm.lock`,
      };
      const opened: string[] = [];
      const racing = FileSystem.make({
        ...host,
        readLink: (entry) =>
          entry === target
            ? host
                .remove(entry)
                .pipe(
                  Effect.andThen(host.writeFileString(entry, "competing file")),
                  Effect.andThen(host.readLink(entry)),
                )
            : host.readLink(entry),
        readFile: (entry) =>
          Effect.sync(() => opened.push(entry)).pipe(Effect.andThen(host.readFile(entry))),
      });
      const refused = yield* makeExecutionCandidate(plan, paths).pipe(
        Effect.provideService(FileSystem.FileSystem, racing),
        Effect.result,
      );
      expect(refused).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "CandidateFingerprintFailed", target },
      });
      expect(opened).toEqual([]);
      expect(yield* host.readFileString(target)).toBe("competing file");

      const inaccessible = FileSystem.make({
        ...racing,
        lstat: (entry) =>
          entry === target
            ? Effect.fail(
                PlatformError.systemError({
                  _tag: "PermissionDenied",
                  module: "FileSystem",
                  method: "lstat",
                  pathOrDescriptor: entry,
                }),
              )
            : host.lstat(entry),
      });
      const denied = yield* makeExecutionCandidate(plan, paths).pipe(
        Effect.provideService(FileSystem.FileSystem, inaccessible),
        Effect.result,
      );
      expect(denied).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "CandidateFingerprintFailed", target },
      });
      expect(opened).toEqual([]);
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
                proposal: "updated" as const,
                readiness: "ready",
                label: "publish",
                run: Effect.sync(() => {
                  appliedCount += 1;
                  return {
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "published",
                  };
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

  it.effect(
    "overlapping material entries keep their framed candidate digest with one read per source",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const root = yield* host.makeTempDirectoryScoped();
        const directory = `${root}/pkg/src`;
        const source = `${directory}/SKILL.md`;
        yield* host.makeDirectory(directory, { recursive: true });
        yield* host.writeFileString(source, "initial");
        const materialPaths = [`${root}/pkg`, directory, source];
        const plan: Plan = {
          _tag: "Plan",
          name: "Overlapping package",
          description: Option.none(),
          materialPaths,
          jobs: [],
        };
        const paths = {
          settingsPath: `${root}/axm.json`,
          lockPath: `${root}/axm.lock`,
          baseDir: root,
        };
        let bytes = 0;
        let directories = 0;
        const counted = FileSystem.make({
          ...host,
          readFile: (file) =>
            host.readFile(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === source) bytes++;
                }),
              ),
            ),
          readDirectory: (file) =>
            host.readDirectory(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === directory) directories++;
                }),
              ),
            ),
        });
        const candidate = yield* makeExecutionCandidate(plan, paths).pipe(
          Effect.provideService(FileSystem.FileSystem, counted),
        );
        const expected = createHash("sha256");
        const leaf = ["pkg/src/SKILL.md", "file", "0", "initial"];
        const contents = ["pkg/src", "directory", ...leaf];
        for (const part of [
          "axm.json",
          "absent",
          "axm.lock",
          "absent",
          "pkg",
          "directory",
          ...contents,
          ...contents,
          ...leaf,
        ])
          expected
            .update(String(Buffer.byteLength(part)))
            .update("\0")
            .update(part)
            .update("\0");
        expect(candidate.materialFingerprint).toBe(expected.digest("hex"));
        expect([directories, bytes]).toEqual([1, 1]);
        const routed = FileSystem.make({
          ...host,
          readFile: (file) =>
            file === source
              ? Effect.succeed(new TextEncoder().encode("separate view"))
              : host.readFile(file),
        });
        expect(
          yield* isExecutionCandidateFresh(candidate, {
            sharedPaths: new Set([source]),
            unshared: counted,
          }).pipe(Effect.provideService(FileSystem.FileSystem, routed)),
        ).toBe(false);
        yield* host.writeFileString(source, "changed");
        expect(
          yield* isExecutionCandidateFresh(candidate).pipe(
            Effect.provideService(FileSystem.FileSystem, counted),
          ),
        ).toBe(false);
        expect([directories, bytes]).toEqual([3, 3]);
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each(["before sealing", "inside the independent gate"] as const)(
    "seals the observed plan input and refuses an edit %s",
    (editAt) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const directory = yield* fs.realPath(
          yield* fs.makeTempDirectoryScoped({ prefix: "axm-shared-validation-" }),
        );
        const material = `${directory}/manifest.json`;
        yield* fs.writeFileString(material, "prepared");
        const reads: Array<string> = [];
        const counted = FileSystem.make({
          ...fs,
          readFile: (target) =>
            fs.readFile(target).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (target === material) reads.push(new TextDecoder().decode(bytes));
                }),
              ),
            ),
        });
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(directory),
          allowUninitialized: true,
        }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
        const output = `${directory}/selected.txt`;
        const context = makeTestContext(directory);
        const planFrom = (selected: string): Plan<FileSystem.FileSystem> => ({
          _tag: "Plan",
          name: "Update material",
          description: Option.none(),
          materialPaths: [material],
          jobs: [
            {
              concurrency: 1,
              steps: [
                {
                  proposal: "updated" as const,
                  readiness: "ready",
                  label: selected,
                  run: fs.writeFileString(output, selected).pipe(
                    Effect.orDie,
                    Effect.as({
                      disposition: "committed" as const,
                      result: "success" as const,
                      message: "updated",
                    }),
                  ),
                },
              ],
            },
          ],
        });
        yield* Effect.gen(function* () {
          const candidate = yield* prepareWorkspaceRead(
            Effect.gen(function* () {
              const inputs = yield* FileSystem.FileSystem;
              const selected = yield* inputs.readFileString(material);
              if (editAt === "before sealing")
                yield* fs.writeFileString(material, "changed before seal");
              return yield* prepareExecutionCandidate(planFrom(selected));
            }),
            "observations",
          );
          const result = yield* resolveExecutionCandidate(
            candidate,
            preapprovedPlanExecution,
            editAt === "before sealing"
              ? undefined
              : {
                  additionalFreshnessMaterialPaths: [material],
                  additionalFreshness: () =>
                    Effect.gen(function* () {
                      const observed = yield* FileSystem.FileSystem;
                      const values = yield* Effect.all(
                        [observed.readFileString(material), observed.readFileString(material)],
                        { concurrency: 2 },
                      ).pipe(Effect.orDie);
                      expect(values).toEqual(["prepared", "prepared"]);
                      return true;
                    }),
                  beforeApply: () =>
                    fs.writeFileString(material, "edited by gate").pipe(Effect.orDie),
                },
          );
          expect(deriveOperationOutcome(result)).toBe("blocked");
          expect(result.blocking?.class).toBe("stale-candidate");
          expect(yield* fs.exists(output)).toBe(false);
          expect(reads).toEqual(
            editAt === "before sealing"
              ? ["prepared", "changed before seal"]
              : ["prepared", "prepared", "edited by gate"],
          );
        }).pipe(
          Effect.provide(
            state.pipe(
              Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, counted)),
              Layer.provideMerge(context.layer),
              Layer.provide(
                ConfigProvider.layer(
                  ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${directory}/home` } }),
                ),
              ),
            ),
          ),
        );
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
                proposal: "updated" as const,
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
                  Effect.as({
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "updated",
                  }),
                ),
              },
              {
                proposal: "updated" as const,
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
                  Effect.as({
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "updated",
                  }),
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
                proposal: "updated" as const,
                readiness: "ready",
                label: "observe",
                run: Effect.gen(function* () {
                  const scope = yield* WorkspaceTransactionScope;
                  heldDuringApply.push(yield* scope.isHeld);
                  lockOnDisk.push(yield* fs.exists(lockPath).pipe(Effect.orDie));
                  return {
                    disposition: "committed" as const,
                    result: "success" as const,
                    message: "observed",
                  };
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
