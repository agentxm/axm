import { describe, expect, it } from "vitest";

import type { ExtensionListDocument } from "@agentxm/workspace-features/inspection";
import { defineSpecification } from "@agentxm/specification-metadata";

import { paintText } from "../../screen/paint-text.js";
import { stripTerminalFormatting } from "../../screen/width.js";
import { listDoc } from "./view.js";

export const specification = defineSpecification({
  requirement: "cli/list/human-inventory-states-each-row",
  title: "The inventory separates management from operational status",
  statement:
    "Root and type-specific human inventories shall open with the selection count and shared agent display names, grouping by type when listing multiple types. They shall retain full extension identities and type-specific details. Count local MCP connections separately from extension rows, identify inline-only connection groups, and place inline connections outside direct installs when grouping by pack. A disabled inline connection may be absent without a missing package warning. Styled inventories shall emphasize each type heading once, subdue group counts, identifier prefixes and management details, and omit icons that would stand alone above a pack reference. A type or agent selection with no matches shall name the selection and offer a broader inventory, while an uninitialized project shall offer initialization. Management shall name the contributing pack, qualifying ambiguous names by publisher, retaining direct declarations and summarizing additional packs as +N until expanded with --verbose. Pack rows shall show active member counts or identify unknown counts. With --by-pack, AXM shall group members under each contributing pack, separate direct-only declarations, and count shared items once in the summary. Each row shall identify management separately from missing, unknown, disabled or unexpected installations. Unknown presence alone shall neither count as detected drift nor prompt a repair. A table with no such exceptions shall omit Status. Ordinary source labels shall name the registry without repeating the identity except where a local MCP connection must identify its source. Verbose output shall recover optional details hidden by terminal width. AXM shall offer bundled recovery for the missing bundled AXM skill and axm lint for other local problems it explains. An unpinned GitHub source may show its repository when the extension name identifies its subpath. Verbose output shall retain the complete locator.",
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

type ListItem = Extract<
  ExtensionListDocument["items"][number],
  { readonly installed: boolean | null }
>;

const item = (fqn: string, facts: Partial<ListItem> = {}): ListItem => {
  const name = facts.name ?? fqn.split("/").at(-1) ?? fqn;
  const base = {
    fqn,
    type: "skill",
    name,
    scope: "project",
    management: "direct",
    installed: true,
    enabled: true,
    version: "1.0.0",
    source: { kind: "registry", locator: `company:${fqn}@^1.0.0`, identity: fqn },
    agents: { configured: [], observed: [] },
    inspection: { state: "not-requested" },
    assessment: { state: "not-checked" },
    ...facts,
  } as const;
  return base.type === "mcp-server"
    ? { ...base, type: "mcp-server", localName: name, resolution: null }
    : { ...base, type: base.type };
};

describe("A person's inventory states each row", () => {
  const doc = listDoc({
    filter: "all",
    items: [
      item("@acme/skills/review", { management: "pack", packOrigins: ["@acme/packs/audit"] }),
      item("github", { type: "mcp-server", source: { kind: "path", locator: "./github" } }),
      item("@acme/skills/triage", { enabled: false }),
      item("@acme/skills/gone", { installed: false }),
      item("@acme/skills/uncertain", { installed: null }),
      item("@legacy/skills/changelog", { management: "leftover", enabled: null }),
    ],
  });

  it("retains an unknown presence without suggesting drift", () => {
    const text = paintText(
      listDoc({
        filter: "all",
        items: [item("@acme/skills/review", { installed: null })],
      }),
      { width: 180, colors: false },
    ).join("\n");
    expect(text).toContain("1 with unknown presence");
    expect(text).not.toMatch(/missing|needs attention|axm lint/u);
  });

  it("keeps management and exceptions distinct and counts only issues that need attention", () => {
    const text = paintText(doc, { width: 200, colors: false }).join("\n");
    expect(text).toMatch(
      /^5 extensions · 1 MCP connection · 2 need attention · 1 with unknown presence/u,
    );
    expect(text).toMatch(/Skills \(5\)\s+Item\s+Management\s+Version\s+Source\s+Status/u);
    expect(text).toContain("MCP connections (1)");
    expect(text).not.toMatch(/\b(?:State|Type)\b/u);
    for (const [name, management, status] of [
      ["review", "via audit", ""],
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

  it("keeps pack references and counts secondary to names and warnings", () => {
    const text = paintText(doc, { width: 160, colors: true, palette: "ansi", emoji: true }).join(
      "\n",
    );
    expect(text.match(/⚡/gu)).toHaveLength(1);
    expect(text).toContain("\u001b[2m(5)\u001b[0m");
    expect(text).toContain("\u001b[2m@acme/skills/\u001b[0mreview");
    expect(text).toContain("\u001b[2maudit\u001b[0m");
    expect(text).toContain("\u001b[33mmissing\u001b[0m");
  });

  it("keeps a long pack heading intact without stranding its icon on a separate line", () => {
    const pack = "@acme/packs/launch-platform-maintenance";
    const byPack = listDoc({
      filter: "all",
      byPack: true,
      items: [item("@acme/skills/check", { management: "pack", packOrigins: [pack] })],
    });
    const render = (width: number) =>
      paintText(byPack, { width, colors: true, emoji: true }).map(stripTerminalFormatting);
    expect(render(80)).toContain(`📦 ${pack}`);
    const narrow = render(40);
    expect(narrow).toContain(pack);
    expect(narrow).not.toContain("📦");
  });

  it("keeps disabled inline connections outside package counts and direct installs", () => {
    const text = paintText(
      listDoc({
        filter: "all",
        byPack: true,
        items: [
          item("@acme/skills/review"),
          {
            type: "mcp-server",
            name: "local",
            localName: "local",
            scope: "project",
            management: "direct",
            enabled: false,
            source: { kind: "inline" },
            agents: { configured: ["codex"], observed: [] },
            configurationPresent: false,
            inspection: { state: "not-requested" },
          },
        ],
      }),
      { width: "unbounded", colors: false },
    ).join("\n");
    expect(text).toMatch(/^1 extension · 1 inline MCP connection/u);
    expect(text).toMatch(
      /Direct only[\s\S]*review[\s\S]*Inline MCP connections[\s\S]*mcps\/local.*disabled/u,
    );
    expect(text).not.toMatch(/missing|needs attention|axm lint/u);
  });

  it("distinguishes connections to the same MCP source and targets the missing one", () => {
    const connection = (name: string, installed: boolean) =>
      item("@acme/mcps/context", { name, installed, type: "mcp-server" });
    const text = paintText(
      listDoc({
        filter: "all",
        items: [item("@acme/skills/review"), connection("work", true), connection("home", false)],
      }),
      { width: "unbounded", colors: false },
    ).join("\n");
    expect(text).toMatch(/^1 extension · 2 MCP connections/u);
    expect(text).toMatch(/mcps\/work.*company:@acme\/mcps\/context/u);
    expect(text).toMatch(/mcps\/home.*company:@acme\/mcps\/context.*missing/u);
    expect(text).toContain("axm show --type mcp-server home");
  });

  it("groups interleaved types and omits Status for enabled rows", () => {
    const agents = { configured: ["claude-code", "codex"], observed: [] };
    const healthy = listDoc({
      filter: "all",
      items: [
        item("@acme/skills/one", { agents }),
        item("@acme/packs/tools", { agents, type: "pack" }),
        item("@acme/skills/two", {
          agents,
          management: "pack",
          packOrigins: ["@acme/packs/tools"],
        }),
      ],
    });
    const text = paintText(healthy, { width: 120, colors: false }).join("\n");
    expect(text).toContain("3 extensions · All enabled\nConfigured for Claude Code and Codex");
    expect(text).toMatch(
      /Skills \(2\)[\s\S]*skills\/one[\s\S]*skills\/two\s+via tools[\s\S]*Packs \(1\)/u,
    );
    expect(text).not.toMatch(/Status|attention|axm lint/u);
  });

  it("qualifies pack collisions and expands every contributor without losing direct management", () => {
    const packOrigins = ["@acme/packs/docs", "@other/packs/docs"];
    const items = [
      item("@acme/skills/shared", { management: "pack", packOrigins }),
      item("@acme/skills/both", { packOrigins }),
      item("@acme/packs/docs", { type: "pack", activeMemberCount: 2 }),
      item("@other/packs/docs", { type: "pack", activeMemberCount: null }),
    ];
    const render = (verbose: boolean) =>
      paintText(listDoc({ filter: "all", items, verbose }), {
        width: "unbounded",
        colors: false,
      }).join("\n");
    const normal = render(false);
    expect(normal).toContain("via @acme/docs +1");
    expect(normal).toContain("direct + @acme/docs +1");
    expect(normal).toMatch(/@acme\/packs\/docs\s+direct \(2 members\)/u);
    expect(normal).toMatch(/@other\/packs\/docs\s+direct \(members unknown\)/u);
    expect(render(true)).toContain("via @acme/docs, @other/docs");
  });

  it("groups filtered members by pack with unique totals, separate direct rows and visible exceptions", () => {
    const text = paintText(
      listDoc({
        filter: "all",
        byPack: true,
        items: [
          item("@acme/skills/shared", {
            management: "pack",
            packOrigins: ["@acme/packs/audit", "@acme/packs/docs"],
            installed: false,
          }),
          item("@acme/skills/both", { packOrigins: ["@acme/packs/docs"] }),
          item("@acme/skills/local"),
          item("@acme/skills/old", { management: "leftover" }),
        ],
      }),
      { width: 120, colors: false },
    ).join("\n");
    expect(text).toMatch(/^4 extensions · 2 need attention/u);
    expect(text).toMatch(
      /@acme\/packs\/audit[\s\S]+shared\s+member.*missing[\s\S]+@acme\/packs\/docs[\s\S]+shared\s+member.*missing/u,
    );
    expect(text).toMatch(/both\s+direct \+ member[\s\S]+Direct only[\s\S]+local\s+direct/u);
    expect(text).toMatch(/Other extensions[\s\S]+old\s+leftover/u);
  });

  it("uses pack names, counts, versions, shared agents and exception status for typed lists", () => {
    const agents = { configured: ["claude-code", "codex"], observed: ["codex", "codex"] };
    const typed = (type: ListItem["type"], items: ReadonlyArray<ListItem>) =>
      paintText(listDoc({ filter: "all", types: [type], items }), {
        width: "unbounded",
        colors: false,
      }).join("\n");
    const skills = typed("skill", [
      item("@acme/skills/one", {
        management: "pack",
        packOrigins: ["@acme/packs/tools"],
        agents,
      }),
      item("@acme/skills/two", { agents, enabled: false }),
    ]);
    expect(skills).toContain(
      "2 skills · 1 enabled\nConfigured for Claude Code and Codex\nFound in Codex",
    );
    expect(skills).toMatch(/@acme\/skills\/one\s+via tools\s+1\.0\.0\s+company/u);
    expect(skills).toMatch(/@acme\/skills\/two\s+direct.*disabled/u);
    expect(
      typed("pack", [item("@acme/packs/tools", { type: "pack", activeMemberCount: 1 })]),
    ).toContain("direct (1 member)");
  });

  it("distinguishes no matches from no workspace and offers only the relevant next action", () => {
    const render = (emptyState: "no-workspace" | "empty-project", agents: string[] = []) =>
      paintText(listDoc({ filter: "all", items: [], types: ["hook"], agents, emptyState }), {
        width: "unbounded",
        colors: false,
      }).join("\n");
    const filtered = render("empty-project");
    expect(filtered).toMatch(/No hook extensions match this selection[\s\S]+axm list/u);
    expect(filtered).not.toMatch(/No extensions installed|axm discover/u);
    expect(render("empty-project", ["claude-code"])).toMatch(
      /No hook extensions match Claude Code[\s\S]+axm hooks list/u,
    );
    expect(render("no-workspace")).toMatch(/No AXM workspace[\s\S]+axm init/u);
    const byAgent = paintText(
      listDoc({ filter: "all", items: [], agents: ["codex"], emptyState: "empty-project" }),
      { width: "unbounded", colors: false },
    ).join("\n");
    expect(byAgent).toMatch(/No extensions or MCP connections match Codex[\s\S]+axm list/u);
    expect(byAgent).not.toMatch(/No extensions installed|axm discover/u);
    const multipleTypes = paintText(
      listDoc({ filter: "all", items: [], agents: ["codex"], types: ["skill", "rule"] }),
      { width: "unbounded", colors: false },
    ).join("\n");
    expect(multipleTypes).toContain("axm list --type skill --type rule");
    const assessment = listDoc({ filter: "outdated", items: [], agents: ["codex"] });
    expect(paintText(assessment, { width: 80, colors: false }).join("\n")).toContain(
      "No outdated extensions found for Codex",
    );
    const empty = listDoc({ filter: "all", items: [], emptyState: "empty-project" });
    expect(paintText(empty, { width: 80, colors: false }).join("\n")).toMatch(
      /axm discover\s+Find your first extension/u,
    );
  });

  it("recovers source and varying observed agents in verbose output at the same width", () => {
    const items = ["claude-code", "codex"].map((id) =>
      item(`@acme/skills/${id}`, { agents: { configured: [], observed: [id] } }),
    );
    const render = (verbose: boolean) =>
      paintText(listDoc({ filter: "all", items, verbose }), {
        width: 40,
        colors: false,
        verbose,
      }).join("\n");
    expect(render(false)).toMatch(/Source, Found in[\s\S]*--verbose/u);
    const details = render(true);
    expect(details).toMatch(/Source\s+company/u);
    expect(details).toMatch(/Found in\s+Claude Code/u);
    expect(details).toMatch(/Found in\s+Codex/u);
    expect(details).not.toContain("--verbose");
  });

  it("names shared agent observations once per group in detailed output", () => {
    const agents = { configured: ["codex"], observed: ["codex", "claude-code"] };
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
    expect(text).toContain("Skills (2)\nFound in Codex and Claude Code");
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
    expect(render(false)).toContain("Skills (2)\nFound in 6 agents (names with --verbose)");
    expect(render(true).match(/Claude Code/gu)).toHaveLength(1);
  });

  it("keeps distinct large agent sets separate when their counts match", () => {
    const common = ["amp", "codex", "cursor", "augment", "goose"];
    const items = ["claude-code", "zed"].map((id) =>
      item(`@acme/skills/${id}`, { agents: { configured: [], observed: [...common, id] } }),
    );
    const render = (verbose: boolean) =>
      paintText(listDoc({ filter: "all", items, verbose }), {
        width: "unbounded",
        colors: false,
        verbose,
      }).join("\n");
    const compact = render(false);
    expect(compact.match(/6 agents/gu)).toHaveLength(2);
    expect(compact.match(/--verbose/gu)).toHaveLength(1);
    expect(compact).not.toContain("Claude Code");
    expect(render(true)).toMatch(/skills\/claude-code.*Claude Code[\s\S]+skills\/zed.*Zed/u);
  });

  it("prioritizes a scoped bundled repair and keeps diagnostics for unrelated problems", () => {
    const text = paintText(
      listDoc({
        filter: "all",
        items: [
          item("@acme/skills/other", { installed: false, scope: "user" }),
          item("@agentxm/skills/axm", {
            installed: false,
            scope: "user",
            source: { kind: "bundled", locator: "workspace" },
          }),
        ],
      }),
      { width: "unbounded", colors: false },
    ).join("\n");
    expect(text).toMatch(/Next\s+axm skills install --scope user --bundled @agentxm\/skills\/axm/u);
    expect(text).toContain("axm lint --scope user");
    expect(text).toContain("axm show --scope user @acme/skills/other");
  });

  it("shortens unambiguous GitHub sources while keeping pins, aliases and verbose locators", () => {
    const paths = ["review", "triage@stable", "different-name"];
    const items = paths.map((path, index) =>
      item(`@acme/skills/${["review", "triage", "alias"][index]}`, {
        source: { kind: "git", locator: `github:acme/tools//skills/${path}` },
      }),
    );
    const render = (verbose: boolean) =>
      paintText(listDoc({ filter: "all", items, verbose }), {
        width: "unbounded",
        colors: false,
      }).join("\n");
    const compact = render(false);
    expect(compact).toMatch(/skills\/review.*\sacme\/tools\n/u);
    expect(compact).toContain("github:acme/tools//skills/triage@stable");
    expect(compact).toContain("github:acme/tools//skills/different-name");
    expect(render(true)).toContain("github:acme/tools//skills/review");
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
