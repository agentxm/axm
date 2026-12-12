import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import * as TestClock from "effect/testing/TestClock";
import type { DesiredStateGraph } from "../workspace-state/index.js";
import {
  applyProjectionPlans,
  applyProjectionPlansWithResults,
  combineObservedProjectionPlans,
  observeObservedPlans,
  planAggregateProjection,
  planSingletonProjection,
  unobservedProjectionPlans,
  withObservedProjectionPlans,
} from "./planning.js";
import type { ProjectionUnitObservation } from "./units.js";

const incompleteGraph: DesiredStateGraph = {
  nodes: [],
  mcpSourceClosures: [],
  problems: [
    {
      type: "pack-manifest-unavailable",
      pack: "@acme/packs/missing",
      path: "agent_extensions/@acme/packs/missing/pack.json",
      reason: "absent",
    },
  ],
  packMembership: [
    {
      settingsName: "missing",
      pack: "@acme/packs/missing",
      enabled: true,
      declared: { status: "unknown", reason: "absent" },
      routes: "unknown",
    },
  ],
};

describe("shared projection planning", () => {
  it.effect("does not construct aggregate render input from an incomplete graph", () => {
    let selected = false;
    return Effect.gen(function* () {
      const failure = yield* planAggregateProjection({
        unitId: "rule:instructions-region",
        targetFile: "AGENTS.md",
        graph: incompleteGraph,
        select: () => {
          selected = true;
          return Effect.succeed({ contributors: ["partial"], exclusions: [] });
        },
        adapter: {
          apply: () => Effect.void,
          observe: () =>
            Effect.succeed({
              unitId: "rule:instructions-region",
              path: "AGENTS.md#rules",
              present: false,
              current: false,
              expectedContributors: [],
              observedContributors: [],
            }),
        },
      }).pipe(Effect.flip);

      expect(failure._tag).toBe("DesiredStateIncomplete");
      expect(selected).toBe(false);
    });
  });

  it.effect("preserves shared receipt updates in plan order across distinct targets", () => {
    let receipts: ReadonlyArray<string> = [];
    const plan = (targetFile: string, contributor: string) =>
      planSingletonProjection({
        unitId: "mcp-server:native-config-entry",
        targetFile,
        contributor,
        adapter: {
          apply: () =>
            Effect.gen(function* () {
              const before = receipts;
              yield* Effect.sleep("10 millis");
              receipts = [...before, contributor];
              return contributor;
            }),
          observe: () =>
            Effect.succeed({
              unitId: "mcp-server:native-config-entry",
              path: targetFile,
              present: true,
              current: true,
              expectedContributors: [contributor],
              observedContributors: [contributor],
            }),
        },
      });

    return Effect.gen(function* () {
      const applying = yield* applyProjectionPlansWithResults([
        plan("shared.json", "a"),
        plan("other.json", "b"),
        plan("shared.json", "c"),
      ]).pipe(Effect.forkChild);
      yield* TestClock.adjust("1 second");
      expect(yield* Fiber.join(applying)).toEqual(["a", "b", "c"]);
      expect(receipts).toEqual(["a", "b", "c"]);
    });
  });
});

describe("observed projection plans", () => {
  /** A singleton plan that counts its observations and writes; `failing` observations refuse. */
  const countedPlan = (targetFile: string, options: { readonly failing?: boolean } = {}) => {
    const counts = { observed: 0, applied: 0 };
    const plan = planSingletonProjection({
      unitId: "skill:agent-skill-directory",
      targetFile,
      contributor: targetFile,
      adapter: {
        apply: () =>
          Effect.sync(() => {
            counts.applied++;
          }),
        observe: () =>
          Effect.suspend(() => {
            counts.observed++;
            return options.failing === true
              ? Effect.fail(`${targetFile} cannot be realized`)
              : Effect.succeed<ProjectionUnitObservation>({
                  unitId: "skill:agent-skill-directory",
                  path: targetFile,
                  present: true,
                  current: counts.observed === 1,
                  expectedContributors: [targetFile],
                  observedContributors: [targetFile],
                });
          }),
      },
    });
    return { plan, counts };
  };

  it.effect("observes fresh on a second take inside the owner call", () =>
    Effect.gen(function* () {
      const { plan, counts } = countedPlan(".claude/skills/a");
      const [first, second] = yield* withObservedProjectionPlans([plan], (observed) =>
        Effect.all([observeObservedPlans(observed), observeObservedPlans(observed)]),
      );
      expect(counts.observed).toBe(2);
      // The second consumer sees the fresh observation, not the handed one.
      expect(first).toMatchObject([{ current: true }]);
      expect(second).toMatchObject([{ current: false }]);
    }),
  );

  it.effect("observes fresh through a handle retained after the owner call returns", () =>
    Effect.gen(function* () {
      const { plan, counts } = countedPlan(".claude/skills/a");
      const retained = yield* withObservedProjectionPlans([plan], (observed) =>
        Effect.succeed(observed),
      );
      expect(yield* retained.take).toEqual(Option.none());
      expect(yield* observeObservedPlans(retained)).toMatchObject([{ current: false }]);
      expect(counts.observed).toBe(2);
    }),
  );

  it.effect("refuses an invalid later plan before the consumer runs or anything is written", () =>
    Effect.gen(function* () {
      const valid = countedPlan(".claude/skills/a");
      const invalid = countedPlan(".claude/skills/b", { failing: true });
      let used = false;
      const failure = yield* withObservedProjectionPlans([valid.plan, invalid.plan], (observed) =>
        Effect.suspend(() => {
          used = true;
          return applyProjectionPlans(observed.plans);
        }),
      ).pipe(Effect.flip);
      expect(failure).toBe(".claude/skills/b cannot be realized");
      expect(used).toBe(false);
      expect(valid.counts.applied + invalid.counts.applied).toBe(0);
    }),
  );

  it.effect(
    "combines owners' observations in plan order, observing fresh only a part with none",
    () =>
      Effect.gen(function* () {
        const first = countedPlan(".claude/skills/a");
        const retained = countedPlan(".claude/skills/b");
        const last = countedPlan(".claude/skills/c");
        const observations = yield* withObservedProjectionPlans([first.plan], (firstObserved) =>
          withObservedProjectionPlans([last.plan], (lastObserved) =>
            observeObservedPlans(
              combineObservedProjectionPlans([
                firstObserved,
                unobservedProjectionPlans([retained.plan]),
                lastObserved,
              ]),
            ),
          ),
        );
        expect(observations.map(({ path }) => path)).toEqual([
          ".claude/skills/a",
          ".claude/skills/b",
          ".claude/skills/c",
        ]);
        const unobserved = combineObservedProjectionPlans([
          unobservedProjectionPlans([first.plan]),
        ]);
        expect(yield* unobserved.take).toEqual(Option.none());
      }),
  );
});
