import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { TestFlagsLayer } from "../../../cli-flags/index.js";
import { makeTestScreen } from "../../../test-support/test-screen.js";
import { buildPermissionSuggestions } from "../permission-suggestions.js";
import { AgentCapabilitiesOutputSchema, handleAgentsCapabilities } from "../capabilities.js";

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
