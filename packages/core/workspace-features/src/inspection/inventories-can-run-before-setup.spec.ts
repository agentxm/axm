import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";

import { ListExtensions } from "./extension-list/list-extensions.js";
import { makeInspectionFixture } from "./testing.js";
import { listMcpServers, listSkills } from "./type-list/type-lists.js";

export const specification = defineSpecification({
  requirement: "cli/inventories-can-run-before-setup",
  title: "Local inventories can run before setup",
  statement:
    "When listing local extensions before workspace setup, AXM shall report detected entries or an empty inventory without requiring or creating workspace settings and resolution state.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation", "actionable-diagnostics"],
  boundaryRationale:
    "Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [
    "apps/cli/src/root/skills/list.test.ts",
    "packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts",
    "packages/core/workspace-features/src/inspection/type-list/type-lists.ts",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

/** An uninitialized workspace: no settings, no accepted resolution state. */
const uninitialized = () => makeInspectionFixture();

describe("Local inventory before setup", () => {
  it.effect("root list reports an empty inventory and writes nothing", () => {
    const fixture = uninitialized();
    return fixture
      .provide(
        Effect.gen(function* () {
          const result = yield* ListExtensions.query({ filter: "all" });
          expect(result.document).toMatchObject({ items: [], count: 0, totalCount: 0 });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("axm.lock")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  it.effect("finds a native skill without taking ownership", () => {
    const fixture = uninitialized();
    fixture.writeFile(
      ".agents/skills/native-only/SKILL.md",
      "---\nname: native-only\ndescription: Native guidance\n---\n# Native\n",
    );
    return fixture
      .provide(
        Effect.gen(function* () {
          const { inventory } = yield* listSkills({});
          expect(inventory).toMatchObject({
            count: 1,
            unmanagedCount: 1,
            installedCount: 1,
            items: [
              {
                name: "native-only",
                classification: { kind: "lifecycle", lifecycle: "unmanaged" },
              },
            ],
          });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("axm.lock")).toBe(false);
          expect(fixture.readFile(".agents/skills/native-only/SKILL.md")).toContain("# Native");
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  // The MCP list also reads settings entries, desired state, and native agent
  // configuration; the other typed lists share the skill list's inventory read.
  it.effect(
    "lists Grok CLI declarations without assuming compatibility imports or enablement",
    () => {
      const fixture = uninitialized();
      const toml = [
        "[compat.cursor]",
        "mcps = false",
        "[mcp_servers.example]",
        'url = "https://example.invalid/mcp"',
        "[mcp_servers.disabled]",
        "enabled = false",
        'url = "https://disabled.invalid/mcp"',
      ].join("\n");
      fixture.writeFile(".grok/config.toml", toml);
      fixture.writeFile(
        ".cursor/mcp.json",
        JSON.stringify({ mcpServers: { desktop: { url: "https://desktop.invalid/mcp" } } }),
      );
      return fixture
        .provide(
          Effect.gen(function* () {
            const cli = yield* listMcpServers({ agents: ["grok-cli"] });
            expect(cli.document.items.map((entry) => entry.name).sort()).toEqual([
              "disabled",
              "example",
            ]);
            for (const entry of cli.document.items) {
              expect(entry).toMatchObject({
                agents: { configured: [], observed: ["grok-cli"] },
                enabled: null,
                management: "unmanaged",
                inspection: { state: "not-requested" },
              });
            }
            const desktop = yield* listMcpServers({ agents: ["cursor"] });
            expect(desktop.document.items.map((entry) => entry.name)).toEqual(["desktop"]);
            expect(fixture.readFile(".grok/config.toml")).toBe(toml);
            expect(fixture.exists("axm.json")).toBe(false);
            expect(fixture.exists("axm.lock")).toBe(false);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );

  it.effect("mcps list", () => {
    const fixture = uninitialized();
    return fixture
      .provide(
        Effect.gen(function* () {
          const { inventory } = yield* listMcpServers({});
          expect(inventory).toMatchObject({ items: [], count: 0 });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("axm.lock")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
