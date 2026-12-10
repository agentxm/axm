import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Ref from "effect/Ref";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import {
  CodingAgentRepository,
  captureAgentOutputAuthority,
  expectedProjectionNames,
  observeAgentOutputs,
  CurrentCanonicalObservationHandoff,
  ProjectionParticipants,
  ProjectionParticipantFailed,
  WorkspaceInvariantFacts,
} from "@agentxm/workspace-kernel/projection";
import { WorkspaceInvariantFactsLive } from "@agentxm/workspace-kernel/projection/live";
import {
  DesiredStateReader,
  SettingsReader,
  WorkspaceLocation,
  workspaceQuery,
  workspaceReadPhaseFor,
  verifyWorkspaceRead,
} from "@agentxm/workspace-kernel/workspace-state";
import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition";
import { makeSyncFixture } from "../../testing/sync-fixture.js";

it.effect(
  "retains aggregate read failures when an unrelated contributor type is incomplete",
  () => {
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: [], rules: { review: { source: "workspace" } } },
      files: {
        "rules/review/rule.json": JSON.stringify({
          type: "rule",
          name: "review",
          owner: "@acme",
          version: "1.0.0",
          title: "Review",
          description: "Review changes",
        }),
        "rules/review/src/RULE.md": "Record review risks.\n",
      },
    });
    // The participant seam supplies a native read failure. The graph retains a
    // real rule contributor plus a problem confined to another extension type.
    const program = Effect.gen(function* () {
      const graph = yield* (yield* DesiredStateReader).graph();
      const owner = yield* WorkspaceInvariantFacts;
      const facts = yield* owner.projectionFactsForGraph(
        {
          ...graph,
          problems: [
            ...graph.problems,
            {
              type: "workspace-owner-missing",
              extensionType: "subagent",
              name: "unrelated",
            },
          ],
        },
        [{ type: "rule", name: "review" }],
      );
      expect(facts).toHaveLength(1);
      expect(facts[0]).toMatchObject({
        subject: { unitId: "rule:instructions-region" },
        authority: { contributors: ["workspace:@acme/rules/review"] },
        observation: { status: "unavailable" },
      });
    }).pipe(
      Effect.provide(Layer.fresh(WorkspaceInvariantFactsLive)),
      Effect.provideService(ProjectionParticipants, {
        aggregates: [
          {
            units: ["rule:instructions-region"],
            projectionPlans: () =>
              Effect.fail(
                new ProjectionParticipantFailed({
                  unitId: "rule:instructions-region",
                  detail: "Native output is unreadable",
                }),
              ),
          },
        ],
        subagents: Option.none(),
      }),
    );
    return workspace
      .provide(program)
      .pipe(
        Effect.provide(
          Layer.merge(NodeServices.layer, makeAxmSkillCompatibilityPolicyLayer("1.0.0")),
        ),
        Effect.ensuring(Effect.sync(workspace.cleanup)),
      );
  },
);

it.effect(
  "projection facts share concurrent equivalent participants and separate graph, selection, strict evidence, layout and fresh authority",
  () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeSyncFixture({
            settings: { agents: [] },
            files: { "projection-witness": "first" },
          }),
        ),
        (world) => Effect.sync(() => world.cleanup()),
      );
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const reads: string[] = [];
      const observe = Effect.gen(function* () {
        reads.push(world.readFile("projection-witness"));
        yield* Deferred.succeed(started, undefined);
        yield* Deferred.await(release);
        return [];
      });
      yield* world.provide(
        workspaceQuery(
          Effect.gen(function* () {
            const owner = yield* WorkspaceInvariantFacts;
            const graph = yield* (yield* DesiredStateReader).graph();
            const query = (name: string) =>
              owner.projectionFactsForGraph(graph, [{ type: "rule", name }]);
            const pair = yield* Effect.all([query("a"), query("b")], { concurrency: 2 }).pipe(
              Effect.forkChild,
            );
            yield* Deferred.await(started);
            yield* Deferred.succeed(release, undefined);
            const [first, second] = yield* Fiber.join(pair);
            expect(first).toBe(second);
            expect(Object.isFrozen(first)).toBe(true);
            expect(reads).toEqual(["first"]);

            yield* owner.projectionFactsForGraph({ ...graph }, [{ type: "rule", name: "a" }]);
            yield* owner.projectionFactsForGraph(graph);
            expect(reads).toHaveLength(3);

            const location = yield* WorkspaceLocation;
            const phase = yield* workspaceReadPhaseFor(location);
            if (phase === undefined) throw new Error("Missing projection execution scope");
            const fileSystem = yield* FileSystem.FileSystem;
            const handoff = { phase, fileSystem, observed: () => Option.none() };
            const withHandoff = Effect.provideService(CurrentCanonicalObservationHandoff, handoff);
            yield* withHandoff(query("a"));
            yield* withHandoff(query("b"));
            yield* Effect.provideService(CurrentCanonicalObservationHandoff, { ...handoff })(
              query("a"),
            );
            expect(reads).toHaveLength(5);
            yield* Ref.update(location.layout, (layout) => ({ ...layout }));
            yield* query("a");
            expect(reads).toHaveLength(6);

            world.writeFile("projection-witness", "fresh");
            yield* verifyWorkspaceRead(query("a"));
            expect(reads.at(-1)).toBe("fresh");
            expect(reads).toHaveLength(7);
          }).pipe(
            Effect.provide(Layer.fresh(WorkspaceInvariantFactsLive)),
            Effect.provideService(ProjectionParticipants, {
              aggregates: [
                {
                  units: ["rule:instructions-region"],
                  projectionPlans: () => observe,
                },
              ],
              subagents: Option.none(),
            }),
          ),
        ),
      );
    }).pipe(
      Effect.scoped,
      Effect.provide(
        Layer.merge(NodeServices.layer, makeAxmSkillCompatibilityPolicyLayer("1.0.0")),
      ),
    ),
);

it.effect(
  "native output readers capture one inventory for equivalent selections and rebuild it for changed decisions, resolver ownership and fresh verification",
  () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeSyncFixture({
            settings: { agents: ["claude-code"] },
            files: { "native-reader": "first", ".claude/skills/review/SKILL.md": "Review" },
          }),
        ),
        (world) => Effect.sync(() => world.cleanup()),
      );
      yield* world.provide(
        workspaceQuery(
          Effect.gen(function* () {
            const repository = yield* CodingAgentRepository;
            const reads: string[] = [];
            const selected = {
              ...repository,
              all: Effect.suspend(() => {
                reads.push(world.readFile("native-reader"));
                return repository.all;
              }),
            };
            const location = yield* WorkspaceLocation;
            const layout = yield* Ref.get(location.layout);
            const authority = yield* captureAgentOutputAuthority();
            if (authority.declaredMcpNames instanceof Set)
              authority.declaredMcpNames.add("changed-by-caller");
            const independent = yield* captureAgentOutputAuthority();
            expect(independent.declaredMcpNames.has("changed-by-caller")).toBe(false);
            const graph = yield* (yield* DesiredStateReader).graph();
            const args = {
              workspaceRoot: location.baseDir,
              scope: location.scope,
              nativeDirectoryInputs: location.nativeDirectoryInputs,
              ...independent,
              desiredAgentIds: new Set(["claude-code"]),
              expectedNames: expectedProjectionNames(graph),
              authoredSkills: { layout, entries: yield* (yield* SettingsReader).entries("skill") },
            };
            const current = observeAgentOutputs(args);
            yield* Effect.gen(function* () {
              const first = yield* current;
              const equivalent = yield* observeAgentOutputs({
                ...args,
                desiredAgentIds: new Set(["claude-code"]),
              });
              expect(equivalent).toBe(first);
              expect(Object.isFrozen(first.outputs)).toBe(true);
              expect(reads).toEqual(["first"]);
              const other = yield* observeAgentOutputs({ ...args, desiredAgentIds: new Set() });
              expect(other).not.toBe(first);
              const locations = yield* observeAgentOutputs({ ...args, retainSkillLocations: true });
              expect(locations.skillLocations).toBeDefined();
              expect(reads).toEqual(["first", "first", "first"]);
              world.writeFile("native-reader", "fresh");
              yield* verifyWorkspaceRead(current);
              expect(reads).toEqual(["first", "first", "first", "fresh"]);
            }).pipe(Effect.provideService(CodingAgentRepository, selected));
          }),
        ),
      );
    }).pipe(
      Effect.scoped,
      Effect.provide(
        Layer.merge(NodeServices.layer, makeAxmSkillCompatibilityPolicyLayer("1.0.0")),
      ),
    ),
);
