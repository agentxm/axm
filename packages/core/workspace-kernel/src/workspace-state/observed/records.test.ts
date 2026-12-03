import { describe, expect, it } from "vitest";
import {
  aggregateWorkspaceRecords,
  configuredRowsByName,
  installedRowsByName,
  type WorkspaceRecordRow,
} from "./records.js";

const row = (
  name: string,
  lifecycle: WorkspaceRecordRow["classification"]["lifecycle"],
  values: Partial<WorkspaceRecordRow> = {},
): WorkspaceRecordRow => ({
  scope: "project",
  type: "skill",
  name,
  classification: { kind: "lifecycle", lifecycle },
  enabled: lifecycle === "configured" || lifecycle === "implicit" ? true : null,
  installed: true,
  agents: [],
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
        classification: { kind: "lifecycle", lifecycle: "configured" },
        source: "workspace",
        enabled: false,
        installed: true,
      }),
    ]);
    expect(configuredRowsByName(records)["review"]?.source).toBe("workspace");
    expect(installedRowsByName(records)["review"]?.installed).toBe(true);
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
