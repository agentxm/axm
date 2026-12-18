/**
 * After an apply, configured-agent verification hands its own observation of
 * each enabled subject to that subject's native observer, or to the Rules
 * region's contributor selection. A package the
 * verification found unusable must still be judged unusable: the observer's
 * answer is exactly the one it gives alone, and never reports drifted content
 * as current.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import {
  AgentOutputStatusProvider,
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  SettingsWriter,
  WorkspaceLocation,
  observeConfiguredTargets,
  resolveConfiguredExtensionObservations,
  verifyWorkspaceRead,
} from "@agentxm/workspace-kernel/workspace-state";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";

const AGENTS = ["claude-code"];

/** The observer's own answer for one row, in a fresh observation phase of its own. */
const ownAnswer = (type: "subagent" | "rule", name: string, installed: boolean) =>
  verifyWorkspaceRead(
    Effect.gen(function* () {
      const desired = yield* DesiredStateReader;
      const observations = yield* resolveConfiguredExtensionObservations(
        yield* AgentOutputStatusProvider,
        {
          readers: { settings: yield* SettingsReader, locks: yield* LockfileReader, desired },
          desiredGraph: yield* desired.graph(),
          type,
          state: "current",
          scope: (yield* WorkspaceLocation).scope,
          agentIds: AGENTS,
          rows: [{ name, targetState: "enabled", installed }],
        },
      );
      return observations.get(name);
    }),
  );

describe("After-apply verification of a Subagent observes its canonical package", () => {
  it.effect(
    "verification of an enabled target reports a restored disabled declaration even if its retained projection is healthy",
    () => {
      const world = makeInstallWorld();
      world.registry.writeSubagent("reviewer", [{ version: "1.0.0" }]);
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
            const check = () =>
              verifyWorkspaceRead(
                observeConfiguredTargets([{ type: "subagent", name: "reviewer" }], AGENTS),
              );
            expect((yield* check()).get("subagent:reviewer")?.agentOutputStatuses[0]?.outcome).toBe(
              "current",
            );
            yield* (yield* SettingsWriter).setEntry("subagent", "reviewer", {
              source: "@acme/subagents/reviewer@1.0.0",
              enabled: false,
            });
            expect((yield* check()).get("subagent:reviewer")).toMatchObject({
              agentOutputStatuses: [{ outcome: "failed", reasonCode: "extension-disabled" }],
            });
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
    },
    { timeout: 60_000 },
  );

  it.effect(
    "a drifted accepted Registry Subagent is not reported current",
    () => {
      const world = makeInstallWorld();
      world.registry.writeSubagent("reviewer", [{ version: "1.0.0" }]);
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
            fs.writeFileSync(
              path.join(
                world.workspace.root,
                fileRegistryPackagePath(world.registry, "subagents", "reviewer"),
                "drift.txt",
              ),
              "Changed locally.",
            );
            const readback = yield* verifyWorkspaceRead(
              observeConfiguredTargets([{ type: "subagent", name: "reviewer" }], AGENTS),
            );
            const answer = readback.get("subagent:reviewer");
            expect(JSON.stringify(answer)).toBe(
              JSON.stringify(yield* ownAnswer("subagent", "reviewer", false)),
            );
            expect(
              answer !== undefined &&
                answer.nativeLocations.length > 0 &&
                answer.agentOutputStatuses.every((outcome) => outcome.outcome === "current"),
            ).toBe(false);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
    },
    { timeout: 60_000 },
  );
});

describe("After-apply verification of an aggregate contributor observes its canonical package", () => {
  it.effect(
    "a drifted acquired Rule fails or answers exactly as its observer does alone",
    () => {
      const world = makeInstallWorld({
        settings: { instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false } },
      });
      world.registry.writeRule("subject", [
        { version: "1.0.0", body: "Follow the subject rule.\n" },
      ]);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            const installed = yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "rule",
                subject: { kind: "source", source: "@acme/rules/subject@1.0.0" },
              }),
            );
            expect(deriveOperationOutcome(installed)).toBe("applied");
            fs.writeFileSync(
              path.join(
                world.workspace.root,
                fileRegistryPackagePath(world.registry, "rules", "subject"),
                "drift.txt",
              ),
              "Changed locally.",
            );
            const readback = yield* Effect.exit(
              verifyWorkspaceRead(
                observeConfiguredTargets([{ type: "rule", name: "subject" }], AGENTS),
              ),
            );
            // The drift makes the subject unusable, so the selection is handed
            // a non-usable observation.
            expect(
              readback._tag === "Failure" ||
                readback.value
                  .get("rule:subject")
                  ?.agentOutputStatuses.some((outcome) => outcome.outcome !== "current"),
            ).toBe(true);
            const own = yield* Effect.exit(ownAnswer("rule", "subject", false));
            expect(
              JSON.stringify(
                readback._tag === "Success" ? readback.value.get("rule:subject") : readback,
              ),
            ).toBe(JSON.stringify(own._tag === "Success" ? own.value : own));
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(world.cleanup)));
    },
    { timeout: 60_000 },
  );
});
