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
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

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
  title: "Update validates the facts used to report an unchanged resolution",
  statement:
    "A change to accepted resolution or declared intent after preparation shall invalidate an update candidate under the lock. Edits confined to unrelated canonical content, native outputs or instruction routes shall be preserved and shall not invalidate an unchanged resolution.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundary: "platform",
  boundaryRationale:
    "Production planning, validation under the workspace lock and settlement services read a native temporary workspace installed from a file Registry; the change is made on disk between planning and apply and the snapshot observes that nothing was written.",
  methods: ["example"],
  derivedFrom: ["cli/update/settles-current-entries-before-apply"],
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
  readonly stale?: boolean;
  readonly apply: (world: InstallWorld) => Restore;
}> = [
  {
    change: "constraint changed",
    entry: "skill:review",
    stale: true,
    apply: ({ workspace }) =>
      rewrite(nodePath.join(workspace.root, "axm.json"), (text) =>
        text.replace("@acme/skills/review", "@acme/skills/review@^2.0.0"),
      ),
  },
  {
    change: "accepted version changed",
    entry: "skill:review",
    stale: true,
    apply: ({ workspace }) =>
      rewrite(nodePath.join(workspace.root, "axm.lock"), (text) =>
        text.replace('version = "1.0.0"', 'version = "2.0.0"'),
      ),
  },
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
      "validates only the selected resolution when $change",
      ({ entry, apply, stale }) =>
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
              const { operationResult, after } = yield* UpdateExtensions.previewOrApply(
                candidate,
                preapprovedPlanExecution,
              ).pipe(
                Effect.map(({ operationResult }) => ({
                  operationResult,
                  after: workspace.snapshot(),
                })),
                Effect.ensuring(Effect.sync(restore)),
              );

              if (stale) {
                expect(operationResult.blocking?.class).toBe("stale-candidate");
                expect(operationResult.units.filter((unit) => unit.state === "unchanged")).toEqual(
                  [],
                );
              } else {
                expect(deriveOperationOutcome(operationResult)).toBe("no-op");
                expect(operationResult.units.find((unit) => unit.id === entry)?.message).toBe(
                  "Resolution unchanged",
                );
              }
              expect(after).toEqual(changed);
            }),
          );
        }),
      60_000,
    );
  },
);
