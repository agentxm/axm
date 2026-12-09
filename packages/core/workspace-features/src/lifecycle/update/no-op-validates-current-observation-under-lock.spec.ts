// Raw filesystem edits change the workspace between planning and apply and
// restore it afterwards, so every change is judged in one installed workspace.
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { isExecutionCandidateFresh } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { ConfiguredAgentOutcomesProvider } from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../testing/install-world.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/update/no-op-validates-current-observation-under-lock",
  title: "Update does not report an entry already current from an observation that changed",
  statement:
    "When the canonical content, a native output or the instruction route of an entry a configured update found already current changes after the update observed it, during planning or after it, the update shall not report that entry as already current; it shall refuse the candidate as stale and write nothing.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Production planning, validation under the workspace lock and settlement services read a native temporary workspace installed from a file Registry; the change is made on disk between planning and apply and the snapshot observes that nothing was written.",
  methods: ["example"],
  derivedFrom: [
    "cli/update/settles-current-entries-before-apply",
    "cli/sync/no-op-convergence-validates-current-observation",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

type Restore = () => void;

/** Rewrite a file; restoring writes the prior bytes back. */
const rewrite = (target: string, edit: (text: string) => string): Restore => {
  const prior = fs.readFileSync(target);
  fs.writeFileSync(target, edit(prior.toString("utf8")));
  return () => fs.writeFileSync(target, prior);
};

/** Move a file or directory out of the workspace; restoring moves it back. */
const moveAside = (target: string, aside: string): Restore => {
  fs.renameSync(target, aside);
  return () => fs.renameSync(aside, target);
};

/** An installed workspace with a current Registry skill and a current Registry rule. */
class CurrentWorkspace extends Context.Service<
  CurrentWorkspace,
  { readonly world: InstallWorld }
>()(
  "@agentxm/workspace-features/lifecycle/update/no-op-validates-current-observation-under-lock.spec/CurrentWorkspace",
) {}

const CurrentWorkspaceLive = Layer.effect(
  CurrentWorkspace,
  Effect.gen(function* () {
    const world = yield* Effect.acquireRelease(
      Effect.sync(() =>
        makeInstallWorld({
          settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
        }),
      ),
      (world) => Effect.sync(world.cleanup),
    );
    const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];
    world.registry.writeSkill("review", accepted);
    world.registry.writeRule("style", accepted);
    yield* world.workspace.provide(
      Effect.gen(function* () {
        yield* applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "skill",
            subject: { kind: "source", source: "@acme/skills/review" },
          }),
        );
        yield* applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "rule",
            subject: { kind: "source", source: "@acme/rules/style" },
          }),
        );
      }),
    );
    return { world };
  }),
).pipe(Layer.provideMerge(NodeServices.layer));

/** What changes after planning, and the entry planning found already current. */
const CHANGES: ReadonlyArray<{
  readonly change: string;
  readonly entry: string;
  readonly apply: (world: InstallWorld) => Restore;
}> = [
  {
    change: "canonical content edited",
    entry: "skill:review",
    apply: ({ workspace, registry }) =>
      rewrite(
        nodePath.join(
          workspace.root,
          fileRegistryPackagePath(registry, "skills", "review"),
          "src",
          "SKILL.md",
        ),
        (text) => `${text}\nEdited after planning.\n`,
      ),
  },
  {
    change: "native output removed",
    entry: "skill:review",
    apply: ({ workspace }) =>
      moveAside(
        nodePath.join(workspace.root, ".claude/skills/review"),
        `${workspace.root}-review-aside`,
      ),
  },
  {
    change: "instruction route removed",
    entry: "rule:style",
    apply: ({ workspace }) =>
      moveAside(nodePath.join(workspace.root, "CLAUDE.md"), `${workspace.root}-claude-aside`),
  },
];

layer(CurrentWorkspaceLive, { excludeTestServices: true, timeout: "2 minutes" })(
  "Update validates entries found already current under the workspace lock",
  (it) => {
    it.effect.each(CHANGES)(
      "refuses the candidate as stale when the $change",
      ({ entry, apply }) =>
        Effect.gen(function* () {
          const { world } = yield* CurrentWorkspace;
          const { workspace } = world;
          yield* workspace.provide(
            Effect.gen(function* () {
              const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
              if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
              const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
              expect(steps.find((step) => step.key === entry)?.artifact?.change).toBe("unchanged");

              const restore = apply(world);
              const changed = workspace.snapshot();
              const { resolution, after } = yield* UpdateExtensions.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              ).pipe(
                Effect.map(({ resolution }) => ({ resolution, after: workspace.snapshot() })),
                Effect.ensuring(Effect.sync(restore)),
              );

              expect(resolution.blocking?.class).toBe("stale-candidate");
              expect(deriveOperationOutcome(resolution)).not.toBe("no-op");
              expect(resolution.units.filter((unit) => unit.state === "unchanged")).toEqual([]);
              expect(after).toEqual(changed);
            }),
          );
        }),
      60_000,
    );

    // The candidate is sealed after the observation, so its fingerprint
    // already covers this change: only the repeated observation refuses it.
    it.effect(
      "refuses the candidate as stale when a native output is removed while the update plans",
      () =>
        Effect.gen(function* () {
          const { world } = yield* CurrentWorkspace;
          const { workspace } = world;
          yield* workspace.provide(
            Effect.gen(function* () {
              const provider = yield* ConfiguredAgentOutcomesProvider;
              const observeSkills = provider.byExtensionType.skill;
              if (observeSkills === undefined) throw new Error("No skill observer is provided.");
              let restore: Restore | undefined;
              const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({})).pipe(
                Effect.provideService(ConfiguredAgentOutcomesProvider, {
                  byExtensionType: {
                    ...provider.byExtensionType,
                    skill: (request) =>
                      observeSkills(request).pipe(
                        Effect.tap(() =>
                          Effect.sync(() => {
                            restore ??= moveAside(
                              nodePath.join(workspace.root, ".claude/skills/review"),
                              `${workspace.root}-review-aside`,
                            );
                          }),
                        ),
                      ),
                  },
                }),
              );
              if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
              const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
              expect(steps.find((step) => step.key === "skill:review")?.artifact?.change).toBe(
                "unchanged",
              );

              const changed = workspace.snapshot();
              const { fresh, resolution, after } = yield* Effect.gen(function* () {
                const fresh = yield* isExecutionCandidateFresh(candidate.execution);
                const { resolution } = yield* UpdateExtensions.previewOrApply(
                  candidate,
                  preapprovedPlanExecution,
                );
                return { fresh, resolution, after: workspace.snapshot() };
              }).pipe(Effect.ensuring(Effect.sync(() => restore?.())));

              expect(restore).toBeDefined();
              expect(fresh).toBe(true);
              expect(resolution.blocking?.class).toBe("stale-candidate");
              expect(resolution.units.filter((unit) => unit.state === "unchanged")).toEqual([]);
              expect(after).toEqual(changed);
            }),
          );
        }),
      60_000,
    );
  },
);
