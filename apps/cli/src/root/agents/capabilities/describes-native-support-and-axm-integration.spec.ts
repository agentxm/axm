import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { TestFlagsLayer } from "../../../cli-flags/index.js";
import { makeTestScreen } from "../../../test-support/test-screen.js";
import { buildPermissionSuggestions } from "../permission-suggestions.js";
import { AgentCapabilitiesOutputSchema, handleAgentsCapabilities } from "../capabilities.js";

export const specification = defineSpecification({
  requirement: "cli/agents/capabilities/describes-native-support-and-axm-integration",
  title: "Agent capabilities distinguish native support from AXM integration",
  statement:
    "When a person inspects a coding agent’s capabilities, AXM shall report native availability separately from AXM integration and qualified installability, distinguish scoped source review from attributable execution verification, expose missing evidence and its age against the quarterly review budget for every capability, preserve declared native locations and conditions, report permissions separately from the extension list and its count, and report the agent’s lifecycle rather than treating a retired agent as unknown. Permission guidance shall name the applicable surface and the destination for the selected scope.",
  class: "functional",
  role: "experience",
  goals: ["agent-interoperability", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "The report is assembled from the shipped capability catalog and emitted through the machine Output; it reads no workspace, so the handler over a captured Output is the whole subject.",
  methods: ["example"],
  derivedFrom: [
    "apps/cli/src/root/agents/capabilities.test.ts",
    "apps/cli/src/root/agents/capabilities.ts",
  ],
  supersedes: [],
  assumptions: [
    "Claude Code models native Skill support that AXM integrates with, and a Hook surface AXM writes for it; Pi models natively-supported, plugin-only, and unresolved surfaces in one agent.",
  ],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "These cases inspect AXM's catalog report; they do not establish that the named vendors or plugins currently realize the modeled behavior.",
      retirementCondition:
        "Verify vendor interoperability through separately identified vendor/runtime evidence when making that claim.",
    },
    {
      limitation:
        "The current catalog provides no planned or unknown AXM-support row for this handler to report; those distinctions retain producer-only fixture evidence.",
      retirementCondition:
        "Exercise a real catalog row or an explicitly controlled production catalog input for each missing report distinction.",
    },
  ],
});

/** Run the report for one agent and decode the machine document it emitted. */
const reportFor = (agentId: string) =>
  Effect.gen(function* () {
    const renderer = makeTestScreen({ machine: true });
    yield* handleAgentsCapabilities(agentId).pipe(
      Effect.provide(Layer.mergeAll(NodeServices.layer, renderer.layer, TestFlagsLayer())),
    );
    return yield* Schema.decodeUnknownEffect(AgentCapabilitiesOutputSchema)(
      renderer.state.results.at(-1)?.result,
    );
  });

describe("Coding-agent capability reports", () => {
  it("directs manual permission changes to the correct Antigravity surface", () => {
    for (const scope of ["user", "project"] as const) {
      expect(buildPermissionSuggestions(["antigravity"], scope)).toEqual([
        expect.objectContaining({
          description: expect.stringMatching(/Antigravity App.*settings UI/u),
        }),
      ]);
    }
    expect(buildPermissionSuggestions(["antigravity-cli"], "project")).toEqual([]);
    expect(buildPermissionSuggestions(["antigravity-cli"], "user")).toEqual([
      expect.objectContaining({
        description: expect.stringMatching(
          /Antigravity CLI.*command\(axm\).*~\/\.gemini\/antigravity-cli\/settings\.json/u,
        ),
      }),
    ]);
  });

  for (const id of ["antigravity", "antigravity-cli"] as const) {
    it.effect(`reports only configuration evidence and the actual AXM integration for ${id}`, () =>
      Effect.gen(function* () {
        const report = yield* reportFor(id);
        for (const [type, axm] of [
          ["skill", "supported"],
          ["subagent", "supported"],
          ["rule", "supported"],
          ["mcp-server", "writer"],
          ["hook", "unsupported"],
        ] as const) {
          const item = report.items.find((row) => row.type === type);
          expect(item).toMatchObject({ native: "native", axm, scopes: "project, user" });
          expect(item?.assessment.native.review?.sources.length).toBeGreaterThan(0);
          if (type === "hook") expect(item?.assessment.installability.status).toBe("unsupported");
          else expect(item?.assessment.axm.verification?.boundary).toBe("configuration");
        }
        const skills = report.items.find((item) => item.type === "skill");
        expect(skills?.locations).toContainEqual(
          expect.objectContaining({
            role: "primary",
            scope: "user",
            path: ".gemini/config/skills",
          }),
        );
        expect(skills?.assessment.installability.conditions.join(" ")).toContain("precedence");
        expect(
          report.items
            .find((item) => item.type === "subagent")
            ?.assessment.installability.limitations.join(" "),
        ).toContain("only project subagents");
      }),
    );
  }

  it.effect("distinguishes native Skill support from AXM hook writing", () =>
    Effect.gen(function* () {
      const report = yield* reportFor("claude-code");

      expect(report.agent).toBe("claude-code");
      expect(report.lifecycle).toBe("active");
      // The two axes are reported separately: the vendor supports Skills
      // natively and AXM integrates with that surface, while the Hook surface
      // exists only because AXM writes it.
      const skill = report.items.find((item) => item.type === "skill");
      expect(skill).toMatchObject({ native: "native", axm: "supported" });
      expect(skill?.assessment.axm).toHaveProperty("verification");
      expect(skill?.assessment.native).toHaveProperty("review");
      expect(skill?.assessment.installability).toHaveProperty("conditions");
      expect(report.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
      expect(report.freshness.map((entry) => entry.capability)).toEqual([
        "skill",
        "mcp-server",
        "subagent",
        "hook",
        "rule",
        "permissions",
      ]);
      expect(report.freshness.every((entry) => entry.budgetDays === 90)).toBe(true);
      expect(skill?.locations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ scope: "project", root: "project", path: ".claude/skills" }),
          expect.objectContaining({ scope: "user", root: "home", path: ".claude/skills" }),
        ]),
      );
      expect(skill?.scopes.length, "the applicable scopes").toBeGreaterThan(0);
      expect(report.items.find((item) => item.type === "hook")?.axm).toBe("writer");
    }),
  );

  it.effect(
    "reports permissions separately from the five extension types for both Grok Build targets",
    () =>
      Effect.gen(function* () {
        for (const [id, surface, writer] of [
          ["cursor", "Desktop", true],
          ["grok-cli", "CLI", false],
        ] as const) {
          const report = yield* reportFor(id);
          expect(report).toMatchObject({
            agent: id,
            name: `Grok Build ${surface}`,
            lifecycle: "active",
            profile: { identity: { product: "Grok Build", surface } },
            count: 5,
            permissions: {
              native: { availability: { via: "native" }, scopes: ["user", "project"] },
              axm: { writer, status: writer ? "supported" : "unsupported", verification: null },
            },
          });
          expect(report.items.map(({ type }) => type)).toEqual([
            "skill",
            "mcp-server",
            "subagent",
            "rule",
            "hook",
          ]);
          expect(report.freshness).toHaveLength(6);
          expect(report.freshness.every((entry) => !entry.reviewMissing)).toBe(true);
          expect(
            report.items.find(({ type }) => type === "skill")?.assessment.axm.verification
              ?.boundary,
          ).toBe("configuration");
          expect(report.permissions.native.review?.sources.length).toBeGreaterThan(0);
        }
      }),
  );

  it.effect("identifies a retired agent without treating it as unknown", () =>
    Effect.gen(function* () {
      const report = yield* reportFor("codemaker");

      expect(report.agent).toBe("codemaker");
      expect(report.lifecycle).toBe("retired");
    }),
  );

  it.effect("distinguishes supported native capability from plugin and unknown surfaces", () =>
    Effect.gen(function* () {
      const report = yield* reportFor("pi");

      expect(report.items.find((item) => item.type === "skill")).toMatchObject({
        native: "native",
        axm: "supported",
      });
      expect(report.items.find((item) => item.type === "subagent")).toMatchObject({
        native: "plugin",
        axm: "unsupported",
      });
      expect(report.items.find((item) => item.type === "mcp-server")).toMatchObject({
        native: "native",
        axm: "writer",
      });
      expect(
        report.items.find((item) => item.type === "mcp-server")?.assessment.installability.status,
      ).toBe("conditional");
    }),
  );
});
