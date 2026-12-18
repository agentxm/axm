import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";

import { ListExtensions } from "./list-extensions.js";
import { makeInspectionFixture, inspectionRegistryUrl } from "../testing.js";

export const specification = defineSpecification({
  requirement: "cli/list/reports-the-cross-type-inventory",
  title: "List reports the current inventory across extension types",
  statement:
    "When listing extensions, AXM shall report the current local inventory matching any requested agent filter across all extension types or the union of explicitly selected types without duplicates, including configured extensions that are disabled or missing. List items shall report management as direct for a direct declaration or pack for a member supplied only by packs, identify each distinct active pack that supplies the extension in either case, and count each item once under its management category. Pack items shall report the active member count across the full workspace independently of list filters, zero for dormant packs and null for unavailable membership.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation", "actionable-diagnostics"],
  boundaryRationale:
    "Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "apps/cli/src/root/list/command.test.ts",
    "packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Cross-type local inventory", () => {
  it.effect(
    "preserves active pack routes in filtered lists without counting dormant routes",
    () => {
      const manifest = (name: string) =>
        JSON.stringify({
          owner: "@acme",
          name,
          type: "pack",
          version: "1.0.0",
          dependencies: { "@acme/skills/review": "*", "@acme/rules/style": "*" },
        });
      const fixture = makeInspectionFixture({
        settings: {
          agents: ["claude-code"],
          owner: "@acme",
          defaultRegistry: "test",
          sources: [{ name: "test", type: "registry", location: inspectionRegistryUrl }],
          skills: { review: { source: "test:@acme/skills/review" } },
          packs: {
            team: { source: "workspace" },
            audit: { source: "workspace" },
            disabled: { source: "workspace", enabled: false },
            missing: { source: "workspace" },
          },
        },
        files: Object.fromEntries(
          ["team", "audit", "disabled"].map((name) => [`packs/${name}/pack.json`, manifest(name)]),
        ),
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            const members = yield* ListExtensions.query({
              filter: "all",
              types: ["skill", "rule"],
            });
            const packOrigins = ["@acme/packs/audit", "@acme/packs/team"];
            expect(members.managementCounts).toMatchObject({ direct: 1, pack: 1 });
            expect(members.items).toMatchObject([
              { name: "style", management: "pack", packOrigins },
              { name: "review", management: "direct", packOrigins },
            ]);
            const packs = yield* ListExtensions.query({
              filter: "all",
              types: ["pack"],
              agents: ["claude-code"],
            });
            expect(packs.items).toMatchObject([
              { name: "audit", activeMemberCount: 2 },
              { name: "disabled", activeMemberCount: 0 },
              { name: "missing", activeMemberCount: null },
              { name: "team", activeMemberCount: 2 },
            ]);
            expect(fixture.requests).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );

  // Repeated names prove inventory identity includes the type.
  it.effect("keeps all seven extension types distinct and selects each type independently", () => {
    const fixture = makeInspectionFixture({
      settings: {
        skills: { example: { source: "@acme/skills/example", enabled: false } },
        mcpServers: { example: { source: "@acme/mcps/example", enabled: true } },
        subagents: { example: { source: "@acme/subagents/example", enabled: true } },
        rules: { example: { source: "@acme/rules/example", enabled: true } },
        hooks: { example: { source: "@acme/hooks/example", enabled: true } },
        knowledge: { example: { source: "@acme/knowledge/example", enabled: true } },
        packs: { example: { source: "@acme/packs/example", enabled: true } },
      },
    });
    const expected = [
      { type: "skill", enabled: false },
      { type: "mcp-server", enabled: true },
      { type: "subagent", enabled: true },
      { type: "rule", enabled: true },
      { type: "hook", enabled: true },
      { type: "knowledge", enabled: true },
      { type: "pack", enabled: true },
    ] as const;
    return fixture
      .provide(
        Effect.gen(function* () {
          const all = yield* ListExtensions.query({ filter: "all" });
          expect(all).toMatchObject({
            filter: "all",
            count: expected.length,
            totalCount: expected.length,
          });
          expect(all.items.map((item) => item.type).sort()).toEqual(
            expected.map((item) => item.type).sort(),
          );
          const selectedTypes = yield* ListExtensions.query({
            types: ["skill", "hook", "skill"],
            filter: "all",
          });
          expect(selectedTypes.count).toBe(2);
          expect(selectedTypes.items.map((item) => item.type).sort()).toEqual(["hook", "skill"]);
          for (const row of expected) {
            expect(all.items.find((item) => item.type === row.type)).toMatchObject({
              ...row,
              name: "example",
              management: "direct",
              installed: false,
            });
            const selected = yield* ListExtensions.query({ types: [row.type], filter: "all" });
            expect(selected.count).toBe(1);
            expect(selected.items).toEqual([
              expect.objectContaining({
                ...row,
                name: "example",
                management: "direct",
                installed: false,
              }),
            ]);
          }
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
