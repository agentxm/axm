import { describe, expect, it } from "vitest";
import {
  aggregateWorkspaceRecords,
  configuredRowsByName,
  desiredRowsByName,
  type WorkspaceRecordRow,
} from "./records.js";

const row = (
  name: string,
  lifecycle: WorkspaceRecordRow["management"],
  values: Partial<WorkspaceRecordRow> = {},
): WorkspaceRecordRow => ({
  scope: "project",
  type: "skill",
  name,
  management: lifecycle,
  enabled: lifecycle === "configured" || lifecycle === "implicit" ? true : null,
  installed: true,
  configuredAgents: [],
  observedAgents: [],
  origins: [],
  paths: [],
  ...values,
});

describe("aggregateWorkspaceRecords", () => {
  it("keeps direct configuration and installed evidence from duplicate observations", () => {
    const records = aggregateWorkspaceRecords([
      row("review", "implicit", { installed: true, origins: ["agent-skill-dir"] }),
      row("review", "configured", { source: "workspace", enabled: false, installed: false }),
    ]);
    expect(records).toEqual([
      expect.objectContaining({
        management: "configured",
        source: "workspace",
        enabled: false,
        installed: true,
      }),
    ]);
    expect(configuredRowsByName(records)["review"]?.source).toBe("workspace");
    expect(desiredRowsByName(records)["review"]?.installed).toBe(true);
  });

  it("keeps scope and extension type as parts of the record identity", () => {
    const records = aggregateWorkspaceRecords([
      row("shared", "configured"),
      row("shared", "configured", { scope: "user" }),
      row("shared", "configured", { type: "hook" }),
    ]);
    expect(records).toHaveLength(3);
  });
});

describe("Agent observations by logical subject", () => {
  it("counts 34 agents once across 44 discoveries, including a single projection row", () => {
    const agents = Array.from({ length: 34 }, (_, i) => "agent-" + String(i).padStart(2, "0"));
    const observedAgents = [...agents, ...agents.slice(0, 10)];
    const paths = observedAgents.map((agent, index) => agent + "/" + String(index));
    const one = row("review", "configured", {
      observedAgents,
      configuredAgents: ["agent-02", "agent-02"],
      paths,
    });
    const split = observedAgents.map((agent, index) =>
      row("review", index === 0 ? "configured" : "unmanaged", {
        observedAgents: [agent],
        configuredAgents: index === 0 ? ["agent-02"] : [],
        paths: paths.slice(index, index + 1),
      }),
    );
    for (const candidates of [[one], split, [...split].reverse()]) {
      const records = aggregateWorkspaceRecords(candidates);
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        management: "configured",
        observedAgents: agents,
        configuredAgents: ["agent-02"],
      });
      expect(records[0]?.paths).toEqual(expect.arrayContaining(paths));
      expect(records[0]?.paths).toHaveLength(44);
    }
  });

  it("keeps uncertainty when only negative and unreadable observations exist", () => {
    const unreadable = row("review", "configured", { installed: null });
    const missing = row("review", "implicit", { installed: false });
    for (const group of [
      [missing, unreadable],
      [unreadable, missing],
    ]) {
      expect(aggregateWorkspaceRecords(group)[0]?.installed).toBeNull();
    }
  });
});
