/**
 * A current Pack planned as one settled unit reports what the Pack planner
 * reports for the same workspace once applied, apart from the differences
 * listed here, each with its reason. Selected Packs that share a member, and
 * a Pack and a member the workspace also declares, are reported each in its
 * own unit while all of them are current, where the Pack planner reports the
 * one closure it writes them in; the Pack specification compares those
 * units. It settles each member on its own, which holds because a Registry
 * package supplies exactly one extension.
 */
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { RuleDefinitionInvalid } from "@agentxm/extension-kinds/instructions";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import { previewPlanExecution, type ResolvedUnit } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { observeSettledInstalls } from "@agentxm/workspace-kernel/reconciliation";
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
import { buildWorkspaceUpdatePlan, SettlesCurrentPacks } from "./configured.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const ACCEPTED = [{ version: "1.0.0", body: "Accepted guidance." }];

/** The Pack unit an update reports, planned settled or through the Pack planner. */
const packUnit = (settlesPacks: boolean, mode: "preview" | "apply") =>
  Effect.gen(function* () {
    const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
    if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
    const { resolution } = yield* UpdateExtensions.previewOrApply(
      candidate,
      mode === "preview" ? previewPlanExecution : preapprovedPlanExecution,
    );
    expect(resolution.units).toHaveLength(1);
    const [unit] = resolution.units;
    if (unit === undefined) throw new Error("Expected the Pack unit");
    return unit;
  }).pipe(Effect.provideService(SettlesCurrentPacks, settlesPacks));

/** A unit without what only one planning path reports. */
const comparable = (unit: ResolvedUnit<unknown>) => ({
  ...unit,
  artifact: {
    ...unit.artifact,
    members: unit.artifact?.members?.filter((member) => !member.id.startsWith("projection:")),
  },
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
  world.registry.writeSubagent("auditor", ACCEPTED);
  world.registry.writeRule("policy", ACCEPTED);
  world.registry.writeHook("guard", ACCEPTED);
  world.registry.writeKnowledge("notes", ACCEPTED);
  world.registry.writePack("toolkit", [
    {
      version: "1.0.0",
      dependencies: {
        "@acme/skills/review": "^1.0.0",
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
 * The label of each step a sweep plans, in order, and whether it is settled,
 * with the release-age records of the plan.
 */
const swept = (settled: Parameters<typeof buildWorkspaceUpdatePlan>[0]["settled"]) =>
  workspaceQuery(
    buildWorkspaceUpdatePlan({
      type: Option.none(),
      planName: "Update extensions",
      planDescription: Option.none(),
      nonInteractive: true,
      settled,
    }),
  ).pipe(
    Effect.map((result) =>
      result._tag === "WorkspaceUpdatePlan"
        ? {
            steps: result.plan.jobs.flatMap((job) =>
              job.steps.map((step) => [step.label, step.settled !== undefined] as const),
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
          const lockfile = yield* (yield* LockfileReader).lockfile;
          const bindings = retainedPackageBindings(lockfile);
          expect(bindings.map(({ type }) => type).sort()).toEqual(
            ["hook", "knowledge", "pack", "rule", "skill", "subagent"].sort(),
          );
          expect(new Set(bindings.map(({ packageKey }) => packageKey)).size).toBe(bindings.length);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  },
  120_000,
);

it.effect(
  "reports the unit the Pack planner reports for a current Pack, with the listed differences",
  () => {
    const world = installedToolkit();
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* installToolkit;

          const plannedPreview = yield* packUnit(false, "preview");
          const settledPreview = yield* packUnit(true, "preview");
          const planned = yield* packUnit(false, "apply");
          const settled = yield* packUnit(true, "apply");

          // A preview of the settled unit already reports the unchanged unit
          // apply will report; the planner forecasts each target updated and
          // learns that nothing changed only when it runs.
          expect([plannedPreview.artifact?.change, plannedPreview.artifact?.members]).toEqual([
            "updated",
            undefined,
          ]);
          expect(settledPreview.artifact).toEqual(settled.artifact);
          // The planner reports the aggregate instruction projection it ran as
          // a member; the settled unit runs no projection step.
          expect(
            planned.artifact?.members
              ?.filter((member) => member.id.startsWith("projection:"))
              .map((member) => [member.id, member.changed]),
          ).toEqual([["projection:aggregate-units", false]]);
          expect(
            settled.artifact?.members?.some((member) => member.id.startsWith("projection:")),
          ).toBe(false);
          // Neither artifact carries its members' agent outcomes, so the
          // verbose row lists no outcome apart from the member it belongs to.
          expect(settled.artifact?.agentOutcomes).toBeUndefined();
          expect(planned.artifact?.agentOutcomes).toBeUndefined();

          expect(comparable(settled)).toEqual(comparable(planned));
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  },
  120_000,
);

it.effect(
  "plans a current Pack with a member the workspace declares when that member is planned",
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
          const settled = yield* observeSettledInstalls({ type: Option.none() });
          expect((yield* swept(settled)).steps).toEqual(
            expect.arrayContaining([
              ["skills/review", true],
              ["@acme/packs/toolkit", true],
            ]),
          );

          // The declared skill no longer re-declares the intent recorded for
          // it, so it is planned, while the Pack, which declares nothing for
          // its members, would still find the member settled.
          const review = settled.get("skill:review");
          if (review === undefined) throw new Error("Expected the skill to be settled");
          const declarationChanged = new Map(settled);
          declarationChanged.set("skill:review", {
            ...review,
            declaration: { ...review.declaration, declaredInSettings: false },
          });
          const replanned = yield* swept(declarationChanged);
          expect(replanned.steps).toContainEqual(["skills/review, @acme/packs/toolkit", false]);
          expect(replanned.steps.filter(([, isSettled]) => isSettled)).toEqual([]);
          // Planned after all, the Pack takes the place, and keeps the
          // release-age records, it has when no Pack is planned settled.
          const planned = yield* swept(declarationChanged).pipe(
            Effect.provideService(SettlesCurrentPacks, false),
          );
          expect(replanned).toEqual(planned);
          expect(replanned.holdbacks).not.toEqual([]);

          // Induce a late planner refusal. The initial observation and settings
          // agree in a real sweep. Only the test changed the declaration above.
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
          const together = new Map(yield* observeSettledInstalls({ type: Option.none() }));
          expect((yield* swept(together)).steps.filter(([, current]) => current)).toHaveLength(3);
          together.set("skill:review", {
            ...review,
            declaration: { ...review.declaration, declaredInSettings: false },
          });
          const before = world.workspace.snapshot();
          let preparations = 0;
          const refused = yield* swept(together).pipe(
            Effect.updateService(RuleManager, (manager) => ({
              ...manager,
              observedPrepareProjection: () =>
                Effect.suspend(() => {
                  preparations++;
                  return Effect.fail(new RuleDefinitionInvalid({ detail: "induced late refusal" }));
                }),
            })),
          );
          expect(preparations).toBe(1);
          expect(refused.steps).toEqual([
            ["skills/review", false],
            ["packs/toolkit", false],
            ["packs/reviewing", false],
          ]);
          expect(refused.errors).toEqual(
            ["toolkit", "reviewing"].map((name) =>
              expect.stringMatching(
                new RegExp(
                  "Rejected candidate @acme/packs/" + name + "@1.0.0.*induced late refusal",
                ),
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
