import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { RuleDefinitionInvalid } from "@agentxm/extension-kinds/instructions";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import { previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import {
  LockfileReader,
  retainedPackageBindings,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { buildWorkspaceUpdatePlan } from "./configured.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const ACCEPTED = [{ version: "1.0.0", body: "Accepted guidance." }];

const packUnit = (mode: "preview" | "apply") =>
  Effect.gen(function* () {
    const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
    if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
    const { operationResult } = yield* UpdateExtensions.previewOrApply(
      candidate,
      mode === "preview" ? previewPlanExecution : preapprovedPlanExecution,
    );
    expect(operationResult.units).toHaveLength(1);
    const [unit] = operationResult.units;
    if (unit === undefined) throw new Error("Expected the Pack unit");
    return unit;
  });

/** A workspace with a Pack that supplies one extension of every member type. */
const installedToolkit = () => {
  const world = makeInstallWorld({
    settings: {
      agents: ["claude-code", "codex"],
      instructionFiles: { fileName: "AGENTS.md" },
    },
  });
  world.registry.writeSkill("review", ACCEPTED);
  world.registry.writeMcp("context", ACCEPTED);
  world.registry.writeSubagent("auditor", ACCEPTED);
  world.registry.writeRule("policy", ACCEPTED);
  world.registry.writeHook("guard", ACCEPTED);
  world.registry.writeKnowledge("notes", ACCEPTED);
  world.registry.writePack("toolkit", [
    {
      version: "1.0.0",
      dependencies: {
        "@acme/skills/review": "^1.0.0",
        "@acme/mcps/context": "^1.0.0",
        "@acme/subagents/auditor": "^1.0.0",
        "@acme/rules/policy": "^1.0.0",
        "@acme/hooks/guard": "^1.0.0",
        "@acme/knowledge/notes": "^1.0.0",
      },
    },
  ]);
  return world;
};

const installToolkit = applyInstallAcceptingExecutionChanges(
  installRequest({ type: "pack", subject: { kind: "source", source: "@acme/packs/toolkit" } }),
);

/**
 * The label of each step a sweep plans, in order, and whether it is selection-only,
 * with the release-age records of the plan.
 */
const swept = () =>
  workspaceQuery(
    buildWorkspaceUpdatePlan({
      type: Option.none(),
      planName: "Update extensions",
      planDescription: Option.none(),
    }),
  ).pipe(
    Effect.map((result) =>
      result._tag === "WorkspaceUpdatePlan"
        ? {
            steps: result.plan.jobs.flatMap((job) =>
              job.steps.map((step) => [step.label, step.selectionOnly !== undefined] as const),
            ),
            errors: result.plan.jobs.flatMap((job) =>
              job.steps.flatMap((step) => (step.readiness === "error" ? [step.errorMessage] : [])),
            ),
            holdbacks: result.plan.releaseAge?.holdbacks,
            bypasses: result.plan.releaseAge?.bypasses,
          }
        : { steps: [] },
    ),
  );

it.effect(
  "binds each accepted Registry package to exactly one extension",
  () => {
    const world = installedToolkit();
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* installToolkit;
          const lockfile = yield* LockfileReader.lockfile;
          const bindings = retainedPackageBindings(lockfile);
          expect(bindings.map(({ type }) => type).sort()).toEqual(
            ["hook", "knowledge", "mcp-server", "pack", "rule", "skill", "subagent"].sort(),
          );
          expect(new Set(bindings.map(({ packageKey }) => packageKey)).size).toBe(bindings.length);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  },
  120_000,
);

it.effect(
  "reports exactly the same resolution in preview and apply for all six member kinds",
  () => {
    const world = installedToolkit();
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* installToolkit;

          const forecast = yield* packUnit("preview");
          const applied = yield* packUnit("apply");
          expect(forecast.artifact).toEqual(applied.artifact);
          expect(applied.state).toBe("unchanged");
          expect(applied.artifact?.members).toHaveLength(7);
          for (const member of applied.artifact?.members ?? []) {
            expect(member.changed).toBe(false);
            expect(member.artifact.nativeLocations).toBeUndefined();
            expect(member.artifact.agentOutputStatuses).toBeUndefined();
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  },
  120_000,
);

it.effect(
  "shares a preparation failure across Packs when one member advances",
  () => {
    const world = installedToolkit();
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills/review" },
            }),
          );
          yield* installToolkit;
          // A newer release of the skill is held back by the minimum release age.
          const published = DateTime.formatIso(yield* DateTime.now);
          world.registry.writeSkill("review", [
            ...ACCEPTED,
            { version: "1.1.0", body: "Fresh.", published },
          ]);
          const initial = yield* swept();
          expect(initial.steps).toEqual([
            ["skills/review", true],
            ["@acme/packs/toolkit", true],
          ]);
          expect(
            initial.holdbacks?.map((record) => [record.target, record.candidateVersion]),
          ).toEqual([
            ["@acme/skills/review", "1.1.0"],
            ["@acme/skills/review", "1.1.0"],
          ]);
          world.registry.writePack("reviewing", [
            {
              version: "1.0.0",
              dependencies: { "@acme/skills/review": "^1.0.0" },
            },
          ]);
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/reviewing" },
            }),
          );
          expect((yield* swept()).steps.filter(([, current]) => current)).toHaveLength(3);
          world.registry.writeRule("policy", [
            ...ACCEPTED,
            { version: "1.1.0", body: "Advanced." },
          ]);
          const before = world.workspace.snapshot();
          let preparations = 0;
          const refused = yield* swept().pipe(
            Effect.updateService(RuleManager, (manager) => ({
              ...manager,
              observedPrepareProjection: () =>
                Effect.suspend(() => {
                  preparations++;
                  return Effect.fail(new RuleDefinitionInvalid({ detail: "induced refusal" }));
                }),
            })),
          );
          expect(preparations).toBe(1);
          // Rejecting a group cannot erase an already evaluated holdback
          // or duplicate it when an independent group's plan is rebuilt.
          expect(refused.holdbacks?.map((record) => record.dependencyPath)).toEqual(
            expect.arrayContaining([
              ["@acme/packs/toolkit", "@acme/skills/review"],
              ["@acme/packs/reviewing", "@acme/skills/review"],
            ]),
          );
          expect(refused.steps).toEqual([
            ["skills/review", false],
            ["mcps/context", false],
            ["subagents/auditor", false],
            ["rules/policy", false],
            ["hooks/guard", false],
            ["knowledge/notes", false],
            ["packs/toolkit", false],
            ["packs/reviewing", false],
          ]);
          expect(refused.errors?.slice(-2)).toEqual(
            ["toolkit", "reviewing"].map((name) =>
              expect.stringMatching(
                new RegExp("Rejected candidate @acme/packs/" + name + "@1.0.0.*induced refusal"),
              ),
            ),
          );
          expect(world.workspace.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  },
  120_000,
);
