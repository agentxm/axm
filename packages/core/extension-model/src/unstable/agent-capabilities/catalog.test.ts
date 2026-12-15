import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import { AGENTS, AgentSchema, capabilityVerificationAgeReport } from "./index.js";
import { AGENT_IDS } from "./identity.js";

const sortedStrings = (values: ReadonlyArray<string>): ReadonlyArray<string> => [...values].sort();
describe("agent capability catalog", () => {
  it("groups the two active Grok Build targets without losing their published identities", () => {
    const targets = AGENTS.filter((agent) => agent.family === "grok-build");
    expect(targets.map((agent) => agent.id).sort()).toEqual(["cursor", "grok-cli"]);
    for (const agent of targets) {
      const surface = agent.id === "cursor" ? "Desktop" : "CLI";
      expect(agent).toMatchObject({
        name: `Grok Build ${surface}`,
        lifecycle: { state: "active" },
        profile: { identity: { product: "Grok Build", surface } },
      });
      for (const { native } of [
        ...Object.values(agent.capabilities),
        agent.instructions,
        agent.permissions,
      ]) {
        expect(native.review?.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
        expect(native.review?.sources).toContainEqual(
          expect.stringMatching(/^https:\/\/docs\.grok\.com\/build\//u),
        );
      }
    }
  });
  it("decodes every typed catalog entry through the schema", () => {
    const decoded = Schema.decodeUnknownSync(Schema.Array(AgentSchema))(AGENTS, {
      onExcessProperty: "error",
    });
    expect(sortedStrings(decoded.map((agent) => agent.id))).toEqual(sortedStrings(AGENT_IDS));
  });
  it("keeps recorded native capability reviews within the research freshness budget", () => {
    const asOf = new Date().toISOString().slice(0, 10);
    const report = capabilityVerificationAgeReport(AGENTS, asOf);
    const overdue = report
      .filter((entry) => entry.reviewedAt !== null && entry.reviewOverdue)
      .map((entry) => `${entry.agentId}:${entry.capability} (${entry.reviewAgeDays} days)`);
    expect(overdue, `Overdue recorded capability reviews:\n${overdue.join("\n")}`).toEqual([]);
  });
  it("marks every universal project .mcp.json reader as shared", () => {
    const readers = AGENTS.flatMap((agent) => {
      const native = agent.capabilities["mcp-server"].native;
      if (!("locations" in native)) return [];
      return native.locations.flatMap((target) =>
        target.scope === "project" && target.path === ".mcp.json"
          ? [{ agentId: agent.id, attribution: target.attribution }]
          : [],
      );
    });

    expect(readers.length).toBeGreaterThanOrEqual(5);
    expect(readers.every((reader) => reader.attribution === "shared")).toBe(true);
  });
  it("keeps every required MCP writer representation in its accepted set", () => {
    for (const agent of AGENTS) {
      const native = agent.capabilities["mcp-server"].native;
      if (!("entryDialect" in native) || native.entryDialect === null) continue;
      const dialect = native.entryDialect;
      const policies = [
        dialect.activationField,
        ...(dialect.stdio === null ? [] : [dialect.stdio.typeField]),
        ...(dialect.remote === null ? [] : [dialect.remote.typeField]),
      ];
      for (const policy of policies) {
        expect(policy.accepted, agent.id).toContainEqual(policy.required);
      }
    }
  });
});
