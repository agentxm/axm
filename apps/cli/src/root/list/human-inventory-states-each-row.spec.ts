import { describe, expect, it } from "vitest";

import type { ExtensionListDocument } from "@agentxm/workspace-features/inspection";
import { defineSpecification } from "@agentxm/specification-metadata";

import { paintText } from "../../screen/paint-text.js";
import { listDoc } from "./view.js";

export const specification = defineSpecification({
  requirement: "cli/list/human-inventory-states-each-row",
  title: "The inventory separates management from operational status",
  statement:
    "The human axm list inventory shall open with its summary and group full extension identities by type with counts. Each row shall identify management separately from missing, unknown, disabled or unexpected installations. A table with no such exceptions shall omit Status. Source shall name the registry without repeating the identity. Verbose output shall recover optional details hidden by terminal width. AXM shall offer axm lint for local problems it explains.",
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
      item("@acme/skills/review", { management: "implicit" }),
      item("github", { type: "mcp-server", source: { kind: "path", locator: "./github" } }),
      item("@acme/skills/triage", { enabled: false }),
      item("@acme/skills/gone", { installed: false }),
      item("@acme/skills/uncertain", { installed: null }),
      item("@legacy/skills/changelog", { management: "leftover", enabled: null }),
    ],
  });

  it("keeps management and exceptions distinct and counts only issues that need attention", () => {
    const text = paintText(doc, { width: 200, colors: false }).join("\n");
    expect(text).toMatch(/^6 extensions · 3 need attention/u);
    expect(text).toMatch(/Skills \(5\)\s+Extension\s+Management\s+Version\s+Source\s+Status/u);
    expect(text).toContain("MCP Servers (1)");
    expect(text).not.toMatch(/\b(?:State|Type)\b/u);
    for (const [name, management, status] of [
      ["review", "via pack", ""],
      ["triage", "direct", "disabled"],
      ["gone", "direct", "missing"],
      ["uncertain", "direct", "unknown"],
      ["changelog", "leftover", "unexpected"],
      ["github", "direct", ""],
    ] as const) {
      const row = text.split("\n").find((line) => line.includes(name));
      expect(
        row
          ?.replace(/^\s*▲\s*/u, "")
          .trim()
          .split(/\s{2,}/u)
          .slice(1),
      ).toEqual([
        management,
        "1.0.0",
        name === "github" ? "./github" : "company",
        ...(status ? [status] : []),
      ]);
    }
  });

  it("groups interleaved types and omits Status for enabled rows", () => {
    const agents = { configured: ["claude-code", "codex"], observed: [] };
    const healthy = listDoc({
      filter: "all",
      items: [
        item("@acme/skills/one", { agents }),
        item("@acme/packs/tools", { agents, type: "pack" }),
        item("@acme/skills/two", { agents, management: "implicit" }),
      ],
    });
    const text = paintText(healthy, { width: 120, colors: false }).join("\n");
    expect(text).toContain("3 extensions · All enabled\nConfigured for Claude Code and Codex");
    expect(text).toMatch(
      /Skills \(2\)[\s\S]*skills\/one[\s\S]*skills\/two\s+via pack[\s\S]*Packs \(1\)/u,
    );
    expect(text).not.toMatch(/Status|attention|axm lint/u);
  });

  it("recovers source and varying observed agents in verbose output at the same width", () => {
    const items = ["claude-code", "codex"].map((id) =>
      item(`@acme/skills/${id}`, { agents: { configured: [], observed: [id, id] } }),
    );
    const render = (verbose: boolean) =>
      paintText(listDoc({ filter: "all", items, verbose }), { width: 40, colors: false }).join(
        "\n",
      );
    expect(render(false)).toMatch(/Source, Observed agents[\s\S]*--verbose/u);
    const details = render(true);
    expect(details).toMatch(/Source\s+company/u);
    expect(details).toMatch(/Observed agents\s+Claude Code/u);
    expect(details).toMatch(/Observed agents\s+Codex/u);
    expect(details).not.toContain("--verbose");
  });

  it("names shared agent observations once per group in detailed output", () => {
    const agents = { configured: ["codex"], observed: ["codex", "codex", "claude-code"] };
    const detailed = listDoc({
      filter: "all",
      verbose: true,
      items: [
        item("@acme/skills/one", { agents }),
        item("@acme/skills/two", { agents }),
        item("@acme/packs/tools", { type: "pack" }),
      ],
    });
    const text = paintText(detailed, { width: 80, colors: false }).join("\n");
    expect(text).toContain("Skills (2)\nObserved in Codex and Claude Code");
    expect(text.match(/Claude Code/gu)).toHaveLength(1);
  });

  it("summarizes long shared observations and expands them once with --verbose", () => {
    const agents = {
      configured: ["codex"],
      observed: ["amp", "codex", "cursor", "augment", "claude-code", "goose"],
    };
    const items = [
      item("@acme/skills/one", { agents }),
      item("@acme/skills/two", { agents }),
      item("@acme/packs/tools", { type: "pack" }),
    ];
    const render = (verbose: boolean) =>
      paintText(listDoc({ filter: "all", items, verbose }), {
        width: "unbounded",
        colors: false,
      }).join("\n");
    expect(render(false)).toContain("Skills (2)\nObserved in 6 agents (names with --verbose)");
    expect(render(true).match(/Claude Code/gu)).toHaveLength(1);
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
