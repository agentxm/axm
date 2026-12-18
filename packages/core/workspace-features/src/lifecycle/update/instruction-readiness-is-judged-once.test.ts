import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { CurrentWorkObserver, type WorkKind } from "@agentxm/host-primitives/work-observation";
import {
  SettingsIoError,
  SettingsReader,
  WorkspaceOperations,
} from "@agentxm/workspace-kernel/workspace-state";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

/** One discovery of the workspace's instruction files. */
const INSTRUCTION_DISCOVERY: WorkKind = "axm.observation.instruction-tree";

const accepted = [{ version: "1.0.0", body: "Accepted guidance." }];

it.effect(
  "a sweep that keeps a current Rule and a current Pack with a Rule member, and advances a Knowledge bundle, judges instruction readiness once",
  () => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          registry.writeRule("style", accepted);
          registry.writeRule("policy", accepted);
          registry.writeKnowledge("handbook", accepted);
          registry.writePack("toolkit", [
            { version: "1.0.0", dependencies: { "@acme/rules/policy": "^1.0.0" } },
          ]);
          for (const [type, name] of [
            ["rule", "style"],
            ["knowledge", "handbook"],
            ["pack", "toolkit"],
          ] as const)
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type,
                subject: { kind: "source", source: `@acme/${toExtensionTypePlural(type)}/${name}` },
              }),
            );
          registry.writeKnowledge("handbook", [
            ...accepted,
            { version: "1.1.0", body: "Advanced guidance." },
          ]);
          const observed: Array<WorkKind> = [];
          const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({})).pipe(
            Effect.provideService(CurrentWorkObserver, {
              record: ({ kind }) => {
                observed.push(kind);
              },
              detailSelected: () => false,
            }),
          );
          if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
          const steps = candidate.execution.plan.jobs.flatMap((job) => job.steps);
          expect(steps.map((step) => [step.label, step.selectionOnly !== undefined])).toEqual([
            ["rules/style", true],
            ["knowledge/handbook", false],
            ["@acme/packs/toolkit", true],
          ]);
          // Only the advancing contributor requires readiness.
          expect(observed.filter((kind) => kind === INSTRUCTION_DISCOVERY)).toHaveLength(1);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
);

it.effect("full planning reports the failed readiness read for an advancing Rule", () => {
  const { workspace, registry, cleanup } = makeInstallWorld({
    settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
  });
  return workspace
    .provide(
      Effect.gen(function* () {
        registry.writeRule("style", accepted);
        yield* applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "rule",
            subject: { kind: "source", source: "@acme/rules/style" },
          }),
        );
        registry.writeRule("style", [...accepted, { version: "1.1.0", body: "Advanced." }]);
        const failure = new SettingsIoError({
          path: "axm.json",
          cause: "instruction settings unavailable",
        });
        const operations = yield* WorkspaceOperations;
        const result = yield* UpdateExtensions.prepare(configuredUpdateRequest({})).pipe(
          Effect.provideService(WorkspaceOperations, {
            ...operations,
            prepare: (mode, body) =>
              operations.prepare(
                mode,
                Effect.gen(function* () {
                  const reader = yield* Effect.serviceOption(SettingsReader);
                  if (Option.isNone(reader)) return yield* body;
                  return yield* Effect.provideService(body, SettingsReader, {
                    ...reader.value,
                    instructionsConfig: Effect.fail(failure),
                  });
                }),
              ),
          }),
          Effect.result,
        );
        expect(result).toEqual(Result.fail(failure));
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});
