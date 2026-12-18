import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { WorkspaceOperations, WorkspaceRecords } from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceInvariantFacts } from "@agentxm/workspace-kernel/projection";
import { writeLocalRulePackage, writeLocalSkillPackage } from "../testing/local-packages.js";
import { SyncWorkspace } from "./sync-workspace.js";
import { applySync, makeSyncFixture, syncRequest } from "../testing/sync-fixture.js";

export const specification = defineSpecification({
  requirement: "cli/sync/no-op-convergence-validates-current-observation",
  title: "Sync does not report convergence from stale workspace observations",
  statement:
    "When a managed projection disappears, workspace settings change, or an owned aggregate changes during observation, sync shall not report a no-op based on the earlier observed state.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "workspace-intent-fidelity"],
  boundaryRationale:
    "Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/sync/realizes-desired-state"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

/** Mutate after a real inventory read from each newly captured phase. */
const afterSkillInventoryObserved = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  onObservation: () => void,
) =>
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;
    return yield* effect.pipe(
      Effect.provideService(WorkspaceOperations, {
        ...operations,
        prepare: (mode, body) =>
          operations.prepare(
            mode,
            Effect.gen(function* () {
              const selected = yield* Effect.serviceOption(WorkspaceRecords);
              if (Option.isNone(selected)) return yield* body;
              const records = selected.value;
              return yield* Effect.provideService(body, WorkspaceRecords, {
                ...records,
                getExtensionInventory: (type, selection) =>
                  records
                    .getExtensionInventory(type, selection)
                    .pipe(
                      Effect.tap(() =>
                        type === "skill" ? Effect.sync(onObservation) : Effect.void,
                      ),
                    ),
              });
            }),
          ),
      }),
    );
  });

describe("Sync no-op observation freshness", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("refuses a no-op when an agent skill disappears during observation", () => {
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        skills: { review: "./vendor/review" },
      },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });

    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          const projection = ".claude/skills/review";
          expect(workspace.exists(projection)).toBe(true);
          let changed = false;
          const result = yield* afterSkillInventoryObserved(
            SyncWorkspace.prepare(syncRequest()),
            () => {
              if (changed) return;
              workspace.remove(projection);
              changed = true;
            },
          ).pipe(Effect.result);
          expect(changed).toBe(true);
          expect(Result.isFailure(result)).toBe(true);
          if (Result.isFailure(result)) {
            expect(result.failure).toMatchObject({
              _tag: "OperationRefused",
              category: "conflict",
            });
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "refuses a no-op when settings change during observation without changing inventory",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          skills: { review: "./vendor/review" },
        },
      });
      cleanups.push(workspace.cleanup);
      writeLocalSkillPackage(workspace.root, { name: "review" });

      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            let changed = false;
            const result = yield* afterSkillInventoryObserved(
              SyncWorkspace.prepare(syncRequest()),
              () => {
                if (changed) return;
                workspace.writeFile("axm.json", `${workspace.readFile("axm.json")}\n`);
                changed = true;
              },
            ).pipe(Effect.result);
            expect(changed).toBe(true);
            expect(Result.isFailure(result)).toBe(true);
            if (Result.isFailure(result)) {
              expect(result.failure).toMatchObject({
                _tag: "OperationRefused",
                category: "conflict",
              });
            }
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("refuses a no-op when an owned aggregate changes after its observation", () => {
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        rules: { review: "./vendor/review" },
      },
    });
    cleanups.push(workspace.cleanup);
    writeLocalRulePackage(workspace.root, { name: "review" });

    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();
          const facts = yield* WorkspaceInvariantFacts;
          let changed = false;
          const observed = {
            ...facts,
            managedOutputFactsForGraph: (graph) =>
              facts.managedOutputFactsForGraph(graph).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (changed) return;
                    workspace.remove("AGENTS.md");
                    changed = true;
                  }),
                ),
              ),
          } satisfies typeof facts;
          const result = yield* SyncWorkspace.prepare(syncRequest()).pipe(
            Effect.provideService(WorkspaceInvariantFacts, observed),
            Effect.result,
          );
          expect(changed).toBe(true);
          expect(Result.isFailure(result)).toBe(true);
          if (Result.isFailure(result)) {
            expect(result.failure).toMatchObject({
              _tag: "OperationRefused",
              category: "conflict",
            });
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
