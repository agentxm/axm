import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";

import { AUTHORING_TYPES, makeAuthoredExtensionFixture, makeInspectionFixture } from "./testing.js";
import {
  ListKnowledge,
  listMcpServers,
  listRules,
  listHooks,
  listPacks,
  listSkills,
  listSubagents,
  type TypeListRow,
  type TypeListRequest,
} from "./index.js";

export const specification = defineSpecification({
  requirement: "cli/type-list-agent-filters-match-any-selected-agent",
  title: "Agent filters match any selected agent",
  statement:
    "When filtering any typed inventory by agents, AXM shall include entries observed by or configured for any selected agent and exclude entries associated with none of them.",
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
      const read = (agents: ReadonlyArray<string>) =>
        type === "skill" ? listSkills({ agents }) : listSubagents({ agents });
      const names = (rows: ReadonlyArray<TypeListRow>) => rows.map((row) => row.name);
      return fixture
        .provide(
          Effect.gen(function* () {
            const claude = yield* read(["claude-code"]);
            expect(names(claude.rows)).toContain("claude-only");
            expect(names(claude.rows)).not.toContain("cursor-only");
            const either = yield* read(["claude-code", "cursor"]);
            expect(names(either.rows)).toEqual(
              expect.arrayContaining(["claude-only", "cursor-only"]),
            );
            const none = yield* read(["not-an-observed-agent"]);
            expect(none.rows).toEqual([]);
            expect(none.inventory.count).toBe(0);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});

describe("Every typed inventory filters configured consumers", () => {
  for (const type of AUTHORING_TYPES)
    it.effect(type, () => {
      const fixture = makeAuthoredExtensionFixture(type);
      const read = (agents: TypeListRequest["agents"]) => {
        switch (type) {
          case "skill":
            return listSkills({ agents });
          case "subagent":
            return listSubagents({ agents });
          case "rule":
            return listRules({ agents });
          case "hook":
            return listHooks({ agents });
          case "pack":
            return listPacks({ agents });
          case "mcp-server":
            return listMcpServers({ agents });
          case "knowledge":
            return ListKnowledge.query({ agents });
        }
      };
      return fixture
        .provide(
          Effect.gen(function* () {
            const before = fixture.snapshot();
            expect((yield* read(undefined)).rows.map((row) => row.name)).toEqual(["example"]);
            expect((yield* read([])).rows.map((row) => row.name)).toEqual(["example"]);
            expect((yield* read(["claude-code"])).rows.map((row) => row.name)).toEqual(["example"]);
            expect((yield* read(["codex", "claude-code"])).rows.map((row) => row.name)).toEqual([
              "example",
            ]);
            const excluded = yield* read(["codex"]);
            expect(excluded.rows).toEqual([]);
            expect(
              "inventory" in excluded ? excluded.inventory.count : excluded.document.count,
            ).toBe(0);
            expect(fixture.requests).toEqual([]);
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
