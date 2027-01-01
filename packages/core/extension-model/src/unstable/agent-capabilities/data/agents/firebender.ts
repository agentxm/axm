import type { Agent } from "../../schema.js";
export const firebenderAgent = {
  id: "firebender",
  name: "Firebender",
  vendor: "Firebender",
  homepage: "https://firebender.com",
  interfaces: ["ide-extension"],
  family: null,
  rootDir: ".firebender",
  lifecycle: {
    state: "retired",
    since: "2026-10-31",
    note: "Firebender ended its plugin coding agent on October 31, 2026. Enterprise agreements may differ.",
    supersededBy: null,
  },
  detection: {
    project: {
      markers: [
        { kind: "dir", path: ".firebender", signal: "definitive", note: null },
        { kind: "file", path: "firebender.json", signal: "definitive", note: null },
      ],
    },
    user: { markers: [{ kind: "dir", path: "~/.firebender", signal: "definitive", note: null }] },
  },
  docs: [
    {
      label: "Firebender service shutdown",
      url: "https://firebender.com/",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: {
          state: "removed",
          since: "2026-10-31",
          note: "The vendor ended the Firebender plugin coding agent product.",
          supersededByType: null,
        },
        notes: null,
        docs: [],
        sources: ["https://docs.firebender.com/multi-agent/skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".firebender/skills",
            shape: "directory",
            role: "primary",
            status: "canonical",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
          {
            scope: "project",
            root: "project",
            path: ".goose/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
          {
            scope: "project",
            root: "project",
            path: ".claude/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
          {
            scope: "project",
            root: "project",
            path: ".codex/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
          {
            scope: "project",
            root: "project",
            path: ".cursor/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
          {
            scope: "project",
            root: "project",
            path: ".agents/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
        ],
      },
      axm: {
        status: "supported",
        writer: null,
      },
    },
    "mcp-server": {
      native: {
        availability: { via: "native" },
        vendorStatus: {
          state: "removed",
          since: "2026-10-31",
          note: "The vendor ended the Firebender plugin coding agent product.",
          supersededByType: null,
        },
        notes:
          "Firebender stores MCP servers under mcpServers in firebender.json and ~/.firebender/firebender.json.",
        docs: [],
        sources: [
          "https://docs.firebender.com/context/mcp/overview",
          "https://firebendercorp.mintlify.app/api-reference/syntax",
        ],
        scopes: ["user", "project"],
        standardsCompliance: "parity",
        convention: "vendor",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: { variables: "braced", defaults: false },

        locations: [],

        entryDialect: null,
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
    subagent: {
      native: {
        availability: { via: "none" },
        vendorStatus: {
          state: "removed",
          since: "2026-10-31",
          note: "The vendor ended the Firebender plugin coding agent product.",
          supersededByType: null,
        },
        notes: "The plugin coding agent ended. Existing configuration files may remain on disk.",
        docs: [],
        sources: ["https://firebender.com/"],
        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://firebender.com/"],
          conditions: [],
          limitations: [
            "Enterprise service agreements may differ. Historical file loading was not exercised.",
          ],
          claimScope: "Availability of custom subagents in the discontinued public IDE plugin.",
        },
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
    hook: {
      native: {
        availability: { via: "none" },
        vendorStatus: {
          state: "removed",
          since: "2026-10-31",
          note: "The vendor ended the Firebender plugin coding agent product.",
          supersededByType: null,
        },
        notes: "The former Hook endpoint redirects to the product shutdown notice.",
        docs: [],
        sources: ["https://firebender.com/"],
        review: {
          reviewedAt: "2026-12-21",
          claimScope: "Availability of the retired Hook surface.",
          sources: ["https://firebender.com/"],
          conditions: [],
          limitations: ["Historical settings may remain on disk."],
        },
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
  },
  instructions: {
    native: {
      availability: { via: "native" },
      vendorStatus: {
        state: "removed",
        since: "2026-10-31",
        note: "The vendor ended the Firebender plugin coding agent product.",
        supersededByType: null,
      },
      notes:
        "Firebender reads .firebender/rules/*.mdc and also supports AGENTS.md; this entry models its primary vendor rule directory.",
      docs: [],
      sources: ["https://docs.firebender.com/multi-agent/global-rules"],
      scopes: ["user", "project"],
      standardsCompliance: "partial",
      convention: "vendor",
      kind: "rules-dir",
      locations: [
        {
          scope: "project",
          root: "project",
          path: ".firebender/rules",
          shape: "directory",
          role: "primary",
          status: "canonical",
          applicability: { kind: "always" },
          provenance: { kind: "capability-sources" },
        },
      ],
      nestedDiscovery: false,
      importSyntax: null,
    },
    axm: {
      status: "unsupported",
      writer: null,
    },
  },
  permissions: {
    native: {
      availability: { via: "unknown" },
      vendorStatus: {
        state: "removed",
        since: "2026-10-31",
        note: "The vendor ended the Firebender plugin coding agent product.",
        supersededByType: null,
      },
      notes:
        "Native availability is not established by this review; absence of a modeled AXM installation target does not establish vendor absence.",
      docs: [],
      sources: [],
    },
    axm: {
      status: "unsupported",
      writer: null,
    },
  },

  profile: {
    identity: {
      product: "Firebender",
      surface: "Firebender IDE agent",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: ["https://docs.firebender.com/api-reference/agents"],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: skill, mcp-server, hook, instructions, permissions.",
      ],
      claimScope: "Explicit registration of custom agent Markdown files",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
