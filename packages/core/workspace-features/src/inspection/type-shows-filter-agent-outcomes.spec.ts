import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { defineSpecification } from "@agentxm/specification-metadata";
import { LocalInspection } from "./index.js";
import { makeAuthoredExtensionFixture, type AuthoringType } from "./testing.js";

export const specification = defineSpecification({
  requirement: "cli/type-shows-filter-agent-outcomes",
  title: "Typed inspection filters outcomes and identifies unconfigured agents",
  statement:
    "Every typed show route shall filter agent output statuses to the selected agents and report each requested unconfigured agent as not configured, without changing workspace membership or durable state.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation", "actionable-diagnostics"],
  boundaryRationale:
    "Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.",
  boundary: "platform",
  methods: ["decision-table", "example"],
  derivedFrom: ["cli/agent-selection-is-membership-or-filter"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Agent-selected extension detail", () => {
  // Every typed show filters through one function; MCP connections compute
  // their agent output statuses on a separate path before that filter, and Packs
  // inspect membership on their own show branch.
  const shownTypes: ReadonlyArray<AuthoringType> = ["skill", "mcp-server", "pack"];
  for (const type of shownTypes)
    it.effect(type, () => {
      const fixture = makeAuthoredExtensionFixture(type);
      const read = (agents: ReadonlyArray<string>) =>
        LocalInspection.query({
          selection: { kind: "identities", identities: ["example"] },
          types: [type],
          agents,
        }).pipe(Effect.map((document) => document.items[0]?.agentOutputStatuses ?? []));
      return fixture
        .provide(
          Effect.gen(function* () {
            const before = fixture.snapshot();
            const unfiltered = yield* read([]);
            const configured = yield* read(["claude-code"]);
            expect(configured).toEqual(unfiltered.filter((row) => row.agentId === "claude-code"));
            const selected = yield* read(["claude-code", "codex", "codex"]);
            expect(selected.filter((row) => row.agentId === "claude-code")).toEqual(configured);
            expect(selected.filter((row) => row.agentId === "codex")).toEqual([
              expect.objectContaining({
                agentId: "codex",
                reasonCode: "agent-not-configured",
                outputCheck: "not-configured",
              }),
            ]);
            expect(
              selected.every((row) => row.agentId === "claude-code" || row.agentId === "codex"),
            ).toBe(true);
            expect(fixture.requests).toEqual([]);
            expect(fixture.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
