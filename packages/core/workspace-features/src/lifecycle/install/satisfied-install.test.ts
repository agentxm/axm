import { fileRegistryPackagePath } from "../../testing/install-world.js";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  SettingsWriter,
  AcceptedResolutionWriter,
  acceptedCanonicalObservation,
  ConfiguredAgentOutcomesProvider,
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  prepareWorkspaceRead,
} from "@agentxm/workspace-kernel/workspace-state";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { type RegistryClient, RegistryClientFactory } from "@agentxm/registry-client";
import { SkillManager } from "@agentxm/workspace-kernel/materialization";
import {
  applyInstall,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";

describe("satisfied install execution", () => {
  it.effect.each(["satisfied", "missing-projection", "changed-constraint"] as const)(
    "%s installs skip only work proven unnecessary",
    (state) => {
      const world = makeInstallWorld();
      world.registry.writeSkill("review", [{ version: "1.0.0", body: "Review carefully." }]);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstall(
              installRequest({
                type: "skill",
                subject: { kind: "source", source: "@acme/skills/review@^1.0.0" },
              }),
            );
            if (state === "missing-projection")
              fs.unlinkSync(path.join(world.workspace.root, ".claude/skills/review"));
            const manager = yield* SkillManager;
            const settings = yield* SettingsWriter;
            const accepted = yield* AcceptedResolutionWriter;
            let lookups = 0;
            let declarations = 0;
            let recordings = 0;
            let materializations = 0;
            const result = yield* applyInstall(
              installRequest({
                type: "skill",
                subject: {
                  kind: "source",
                  source:
                    state === "changed-constraint"
                      ? "@acme/skills/review@*"
                      : "@acme/skills/review@^1.0.0",
                },
              }),
            ).pipe(
              Effect.updateService(RegistryClientFactory, (factory) => ({
                ...factory,
                forEndpoint: (...args) =>
                  factory.forEndpoint(...args).pipe(
                    Effect.map((client: RegistryClient): RegistryClient => ({
                      ...client,
                      extensionExists: (lookup) => {
                        lookups += 1;
                        return client.extensionExists(lookup);
                      },
                    })),
                  ),
              })),
              Effect.provideService(SettingsWriter, {
                ...settings,
                setEntry: (type, name, entry, options) => {
                  if (type === "skill" && name === "review") declarations += 1;
                  return settings.setEntry(type, name, entry, options);
                },
              }),
              Effect.provideService(AcceptedResolutionWriter, {
                ...accepted,
                setAccepted: (type, key, entry, options) => {
                  if (type === "skill" && key === "review") recordings += 1;
                  return accepted.setAccepted(type, key, entry, options);
                },
              }),
              Effect.provideService(SkillManager, {
                ...manager,
                materializeInstall: (args) => {
                  if (args.ref.skill.name === "review") materializations += 1;
                  return manager.materializeInstall(args);
                },
              }),
            );
            const work = state === "satisfied" ? 0 : 1;
            expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe(
              work ? "applied" : "no-op",
            );
            expect(lookups).toBe(state === "changed-constraint" ? 1 : 0);
            expect(materializations).toBe(work);
            expect(declarations).toBe(work);
            expect(recordings).toBe(work);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
    },
  );

  it.effect("a missing locator still refuses before selection or a local conflict", () => {
    const world = makeInstallWorld();
    world.registry.writeSkill("review", [{ version: "1.0.0", body: "Review carefully." }]);
    return world.workspace
      .provide(
        Effect.gen(function* () {
          const source = "@acme/skills/review@1.0.0";
          yield* applyInstall(installRequest({ subject: { kind: "source", source } }));
          const missing = (locator: string, names: ReadonlyArray<string>) =>
            applyInstall(
              installRequest({
                type: "skill",
                subject: { kind: "source", source: locator },
                names,
              }),
            ).pipe(Effect.flip);
          const before = world.workspace.snapshot();
          for (const names of [[], ["review"]]) {
            expect(yield* missing("@acme/skills/absent@1.0.0", names)).toMatchObject({
              category: "not_found",
              detail: 'Skill "@acme/skills/absent" was not found in configured registries',
            });
          }
          expect(world.workspace.snapshot()).toEqual(before);
          world.registry.cleanup();
          fs.writeFileSync(
            path.join(
              world.workspace.root,
              fileRegistryPackagePath(world.registry, "skills", "review"),
              "drift.txt",
            ),
            "Changed locally.",
          );
          expect(yield* missing(source, [])).toMatchObject({
            category: "not_found",
            detail: 'Skill "@acme/skills/review" was not found in configured registries',
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  });

  it.effect("a Subagent observer observes live content past an earlier phase's observation", () => {
    const world = makeInstallWorld();
    world.registry.writeSubagent("reviewer", [{ version: "1.0.0" }]);
    const observe = (
      rowObservation: Effect.Success<ReturnType<typeof acceptedCanonicalObservation>>,
    ) =>
      Effect.gen(function* () {
        const provider = yield* ConfiguredAgentOutcomesProvider;
        const subagent = provider.byExtensionType.subagent;
        if (subagent === undefined) return yield* Effect.die("no Subagent observer");
        const desired = yield* DesiredStateReader;
        const evaluation = yield* desired.evaluate();
        const observations = yield* subagent({
          readers: { settings: yield* SettingsReader, locks: yield* LockfileReader, desired },
          type: "subagent",
          state: "current",
          scope: (yield* WorkspaceLocation).scope,
          agentIds: evaluation.inputs.settings.agents ?? [],
          rows: [
            {
              name: "reviewer",
              targetState: "enabled",
              installed: true,
              ...Option.match(rowObservation, {
                onNone: () => ({}),
                onSome: (acceptedCanonical) => ({ acceptedCanonical }),
              }),
            },
          ],
        });
        return observations.get("reviewer");
      });
    return world.workspace
      .provide(
        Effect.gen(function* () {
          const installed = yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "subagent",
              subject: { kind: "source", source: "@acme/subagents/reviewer@1.0.0" },
            }),
          );
          expect(deriveOperationOutcome(installed)).toBe("applied");
          const accepted = acceptedCanonicalObservation({ type: "subagent", name: "reviewer" });
          const earlier = yield* prepareWorkspaceRead(accepted, "documents");
          // The package drifts after the earlier phase observed it as usable.
          fs.writeFileSync(
            path.join(
              world.workspace.root,
              fileRegistryPackagePath(world.registry, "subagents", "reviewer"),
              "drift.txt",
            ),
            "Changed locally.",
          );
          const { answer, live } = yield* prepareWorkspaceRead(
            Effect.gen(function* () {
              const live = yield* observe(Option.none());
              const answer = yield* observe(earlier);
              return { answer, live };
            }),
            "documents",
          );
          expect(JSON.stringify(answer)).toBe(JSON.stringify(live));
          expect(
            answer !== undefined &&
              answer.nativeLocations.length > 0 &&
              answer.agentOutcomes.every((outcome) => outcome.outcome === "current"),
          ).toBe(false);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
  });
});
