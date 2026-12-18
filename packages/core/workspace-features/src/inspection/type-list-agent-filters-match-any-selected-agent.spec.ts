import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as TestClock from "effect/testing/TestClock";
import { defineSpecification } from "@agentxm/specification-metadata";

import {
  AUTHORING_TYPES,
  makeAuthoredExtensionFixture,
  makeInspectionFixture,
  makeInstalledSkillFixture,
} from "./testing.js";
import { ListExtensions, listByType } from "./index.js";

export const specification = defineSpecification({
  requirement: "cli/type-list-agent-filters-match-any-selected-agent",
  title: "Agent filters match any selected agent",
  statement:
    "When filtering a root or typed inventory by agents, AXM shall retain only entries of the selected types observed by or configured for any selected agent, applying that selection before source assessment and coverage counts.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation", "actionable-diagnostics"],
  boundaryRationale:
    "Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "apps/cli/src/root/skills/list.test.ts",
    "apps/cli/src/root/subagents/list/handler.test.ts",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const document = (name: string) =>
  `---\nname: ${name}\ndescription: Fixture guidance\n---\n# ${name}\n`;

describe("Agent-selected inventories", () => {
  it.effect("intersects the selected agents and types across the local inventory", () => {
    const fixture = makeInspectionFixture({
      settings: {
        agents: ["claude-code", "cursor"],
        rules: { style: { source: "@acme/rules/style", enabled: false } },
      },
      files: {
        ".claude/skills/review/SKILL.md": document("review"),
        ".cursor/skills/format/SKILL.md": document("format"),
        ".claude/agents/triage.md": document("triage"),
      },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const claude = yield* ListExtensions.query({ filter: "all", agents: ["claude-code"] });
          expect(claude.items.map(({ name }) => name).sort()).toEqual([
            "review",
            "style",
            "triage",
          ]);
          const skills = yield* ListExtensions.query({
            filter: "all",
            agents: ["claude-code", "cursor"],
            types: ["skill"],
          });
          expect(skills.items.map(({ name }) => name).sort()).toEqual(["format", "review"]);
          expect(fixture.requests).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  it.effect("excludes unrelated installations before requesting or counting updates", () => {
    const fixture = makeInstalledSkillFixture();
    return fixture
      .provide(
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-03-03T12:00:00Z"));
          const excluded = yield* ListExtensions.query({ filter: "outdated", agents: ["codex"] });
          expect(excluded).toMatchObject({
            items: [],
            totalCount: 0,
            coverage: { eligible: 0, checked: 0, unknown: 0, notApplicable: 0 },
          });
          expect(fixture.requests).toEqual([]);
          const included = yield* ListExtensions.query({
            filter: "outdated",
            agents: ["codex", "claude-code"],
          });
          expect(included).toMatchObject({ totalCount: 1, coverage: { eligible: 1, checked: 1 } });
          expect(fixture.requests).toHaveLength(1);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  for (const type of ["skill", "subagent"] as const)
    it.effect(type, () => {
      const files =
        type === "skill"
          ? {
              ".claude/skills/claude-only/SKILL.md": document("claude-only"),
              ".cursor/skills/cursor-only/SKILL.md": document("cursor-only"),
            }
          : {
              ".claude/agents/claude-only.md": document("claude-only"),
              ".cursor/agents/cursor-only.md": document("cursor-only"),
            };
      const fixture = makeInspectionFixture({
        settings: { agents: ["claude-code", "cursor"] },
        files,
      });
      const read = (agents: ReadonlyArray<string>) => listByType({ type, agents });
      const names = (rows: ReadonlyArray<{ readonly name: string }>) => rows.map((row) => row.name);
      return fixture
        .provide(
          Effect.gen(function* () {
            const claude = yield* read(["claude-code"]);
            expect(names(claude.items)).toContain("claude-only");
            expect(names(claude.items)).not.toContain("cursor-only");
            const either = yield* read(["claude-code", "cursor"]);
            expect(names(either.items)).toEqual(
              expect.arrayContaining(["claude-only", "cursor-only"]),
            );
            const none = yield* read(["not-an-observed-agent"]);
            expect(none.items).toEqual([]);
            expect(none.count).toBe(0);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});

describe("Every typed inventory filters configured consumers", () => {
  for (const type of AUTHORING_TYPES)
    it.effect(type, () => {
      const fixture = makeAuthoredExtensionFixture(type);
      const read = (agents: ReadonlyArray<string> | undefined) => listByType({ type, agents });
      return fixture
        .provide(
          Effect.gen(function* () {
            const before = fixture.snapshot();
            expect((yield* read(undefined)).items.map((row) => row.name)).toEqual(["example"]);
            expect((yield* read([])).items.map((row) => row.name)).toEqual(["example"]);
            expect((yield* read(["claude-code"])).items.map((row) => row.name)).toEqual([
              "example",
            ]);
            expect((yield* read(["codex", "claude-code"])).items.map((row) => row.name)).toEqual([
              "example",
            ]);
            const excluded = yield* read(["codex"]);
            expect(excluded.items).toEqual([]);
            expect(excluded.count).toBe(0);
            expect(fixture.requests).toEqual([]);
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
