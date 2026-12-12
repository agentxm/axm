import { describe, expect, it } from "vitest";

import type { ExtensionListDocument } from "@agentxm/workspace-features/inspection";
import { defineSpecification } from "@agentxm/specification-metadata";

import { paintText } from "../../screen/paint-text.js";
import { listDoc } from "./view.js";

export const specification = defineSpecification({
  requirement: "cli/list/human-inventory-states-each-row",
  title: "A person's inventory states each row's local state in one column",
  statement:
    "When `axm list` renders an inventory for a person, each row shall state in one State column how desired state explains it and whether it is missing, of unknown installation, or disabled, its Source column shall name a registry extension's registry rather than repeat its identity, and an inventory with a row that `axm lint` explains shall offer `axm lint` as its next command.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "The list view is a pure function of the inventory document, so the rendered document decides the obligation in memory.",
  methods: ["example"],
  derivedFrom: ["cli/list/human-inventory-reports-local-state"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

type ListItem = ExtensionListDocument["items"][number];

const item = (fqn: string, facts: Partial<ListItem> = {}): ListItem => ({
  fqn,
  type: "skill",
  name: fqn.split("/").at(-1) ?? fqn,
  scope: "project",
  management: "configured",
  installed: true,
  enabled: true,
  version: "1.0.0",
  source: { kind: "registry", locator: `company:${fqn}@^1.0.0`, identity: fqn },
  agents: { configured: [], observed: [] },
  inspection: { state: "not-requested" },
  assessment: { state: "not-checked" },
  ...facts,
});

describe("A person's inventory states each row", () => {
  const doc = listDoc({
    filter: "all",
    items: [
      item("@acme/skills/review"),
      item("@acme/skills/triage", { enabled: false }),
      item("@acme/skills/gone", { installed: false }),
      item("@legacy/skills/changelog", { management: "leftover", enabled: null }),
      item("github", { type: "mcp-server", source: { kind: "path", locator: "./github" } }),
    ],
  });

  it("states management and every departure from an installed, enabled row in one column", () => {
    const text = paintText(doc, { width: 200, colors: false }).join("\n");
    expect(text).toContain("State");
    expect(text).not.toMatch(/Management|Installed/u);
    for (const [name, state] of [
      ["review", "managed"],
      ["triage", "managed, disabled"],
      ["gone", "managed, missing"],
      ["changelog", "leftover"],
      ["github", "managed"],
    ] as const) {
      const row = text.split("\n").find((line) => line.includes(name));
      expect(row).toContain(state);
      expect(row).toContain(name === "github" ? "./github" : "company");
    }
  });
  it("keeps states and full identities together on narrow terminals", () => {
    const text = paintText(doc, { width: 40, colors: false }).join("\n");
    expect(text).toMatch(/@acme\/skills\/triage[\s\S]*?disabled/u);
    expect(text).toMatch(/@acme\/skills\/gone[\s\S]*?missing/u);
    expect(text).toMatch(/@legacy\/skills\/changelog[\s\S]*?leftover/u);
    expect(text).toContain("axm show @acme/skills/gone");
  });

  it("offers axm lint once as the next command", () => {
    const text = paintText(doc, { width: 200, colors: false }).join("\n");
    expect(text.match(/axm lint/gu)).toHaveLength(1);
    expect(text).toMatch(/Next\s+axm lint/u);
  });
});
