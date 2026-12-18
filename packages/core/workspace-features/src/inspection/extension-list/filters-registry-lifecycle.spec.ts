import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import { expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { ListExtensions } from "./list-extensions.js";
import { makeInstalledSkillFixture } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/list/filters-registry-lifecycle",
  title: "Lifecycle listings distinguish archival and deprecation and combine them as a union",
  statement:
    "An explicitly requested archived or deprecated listing shall select installations carrying the corresponding Registry metadata, the combined lifecycle listing shall return each installation matching either status once, and every matching row shall preserve separate archival and deprecation metadata including available replacement guidance, without mutating the workspace.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation", "actionable-diagnostics"],
  boundary: "platform",
  boundaryRationale:
    "Production inventory and Registry decoding inspect a temporary workspace through a recorded Registry port; a decision table covers independent and overlapping lifecycle states and verifies the workspace remains unchanged.",
  methods: ["decision-table"],
  derivedFrom: ["cli/list/reports-deprecation-guidance", "cli/list/ordinary-inventory-is-local"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const archival = { archivedAt: "2026-03-02T00:00:00.000Z", message: "Publication is closed." };
const deprecation = {
  deprecatedAt: "2026-03-01T00:00:00.000Z",
  reason: "superseded",
  message: "Use the replacement.",
  replacement: { status: "available", fqn: "@acme/skills/replacement" },
};

interface LifecycleState {
  readonly name: string;
  readonly archived: boolean;
  readonly deprecated: boolean;
  readonly matches: ReadonlyArray<string>;
}

const states: Record<"active" | "archived" | "deprecated" | "both", LifecycleState> = {
  active: { name: "active", archived: false, deprecated: false, matches: [] },
  archived: {
    name: "archived",
    archived: true,
    deprecated: false,
    matches: ["archived", "lifecycle"],
  },
  deprecated: {
    name: "deprecated",
    archived: false,
    deprecated: true,
    matches: ["deprecated", "lifecycle"],
  },
  both: {
    name: "both",
    archived: true,
    deprecated: true,
    matches: ["archived", "deprecated", "lifecycle"],
  },
};

// Each single-status filter rejects the other status and selects metadata even
// when the summary state names the other status; the union selects each status
// once and excludes active installations.
for (const [filter, state] of [
  ["archived", states.archived],
  ["archived", states.deprecated],
  ["deprecated", states.deprecated],
  ["deprecated", states.archived],
  ["deprecated", states.both],
  ["lifecycle", states.active],
  ["lifecycle", states.archived],
  ["lifecycle", states.deprecated],
  ["lifecycle", states.both],
] as const)
  it.effect(`${filter} selects ${state.name} metadata independently`, () => {
    const fixture = makeInstalledSkillFixture({
      index: {
        versions: [{ version: "1.0.0", published: "2026-01-01T00:00:00.000Z" }],
        ...(state.archived ? { archival } : {}),
        ...(state.deprecated ? { deprecation } : {}),
      },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const before = fixture.snapshot();
          const result = yield* ListExtensions.query({ filter });
          expect(result).toMatchObject({
            filter,
            count: state.matches.includes(filter) ? 1 : 0,
            coverage: { eligible: 1, checked: 1, unknown: 0, notApplicable: 0 },
          });
          for (const item of result.items) {
            if (item.assessment.state !== "archived" && item.assessment.state !== "deprecated")
              throw new Error("Expected an assessed lifecycle match");
            if (state.archived) {
              expect(item.assessment.archival?.message).toBe(archival.message);
              expect(
                item.assessment.archival && DateTime.formatIso(item.assessment.archival.archivedAt),
              ).toBe(archival.archivedAt);
            } else expect(item.assessment.archival).toBeUndefined();
            if (state.deprecated)
              expect(item.assessment.deprecation).toMatchObject({
                reason: deprecation.reason,
                message: deprecation.message,
                replacement: deprecation.replacement,
              });
            else expect(item.assessment.deprecation).toBeUndefined();
          }
          expect(fixture.requests).toHaveLength(1);
          expect(fixture.snapshot()).toEqual(before);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

it.effect(
  "independent listing decisions reuse one Registry response and the next query sees withdrawal",
  () => {
    const versions = [{ version: "1.0.0", published: "2026-01-01T00:00:00.000Z" }];
    const fixture = makeInstalledSkillFixture({ index: { versions, archival, deprecation } });
    const evaluate = workspaceQuery(
      Effect.all(
        [
          ListExtensions.query({ filter: "archived" }),
          ListExtensions.query({ filter: "deprecated" }),
        ],
        { concurrency: 2 },
      ),
    );
    return fixture
      .provide(
        Effect.gen(function* () {
          const [archived, deprecated] = yield* evaluate;
          expect(archived.items).toMatchObject([
            { assessment: { archival: { message: archival.message } } },
          ]);
          expect(deprecated.items).toMatchObject([
            { assessment: { deprecation: { message: deprecation.message } } },
          ]);
          expect(fixture.requests).toHaveLength(1);
          fixture.publish({ versions, deprecation });
          const [available, stillDeprecated] = yield* evaluate;
          expect(available.items).toEqual([]);
          expect(stillDeprecated.items).toMatchObject([
            { assessment: { deprecation: { message: deprecation.message } } },
          ]);
          expect(fixture.requests).toHaveLength(2);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);
