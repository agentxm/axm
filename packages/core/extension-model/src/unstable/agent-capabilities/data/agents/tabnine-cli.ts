import {
  reviewedHooks,
  regex,
  nativeEvent,
  beforeTool,
  afterTool,
  sessionStart,
} from "../hook-events.js";
import type { Agent } from "../../schema.js";
export const tabnineCliAgent = {
  id: "tabnine-cli",
  name: "Tabnine CLI",
  vendor: "Tabnine",
  homepage: "https://www.tabnine.com/platform-cli/",
  interfaces: ["cli"],
  family: null,
  rootDir: ".tabnine",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [{ kind: "dir", path: ".tabnine", signal: "definitive", note: null }] },
    user: { markers: [{ kind: "dir", path: "~/.tabnine", signal: "definitive", note: null }] },
  },
  docs: [
    {
      label: "Tabnine CLI",
      url: "https://www.tabnine.com/platform-cli/",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: [
          "https://docs.tabnine.com/main/getting-started/tabnine-cli/features/agent-skills",
        ],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".tabnine/agent/skills",
            shape: "directory",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
          },
          {
            scope: "user",
            root: "home",
            path: ".tabnine/agent/skills",
            shape: "directory",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
          },
          {
            scope: "project",
            root: "project",
            path: ".agents/skills",
            shape: "directory",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
          },
          {
            scope: "user",
            root: "home",
            path: ".agents/skills",
            shape: "directory",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
          },
        ],

        review: {
          reviewedAt: "2027-01-01",
          sources: [
            "https://docs.tabnine.com/main/getting-started/tabnine-cli/features/agent-skills",
          ],
          conditions: [],
          limitations: ["No vendor runtime or AXM writer execution was performed."],
          claimScope:
            "Tabnine CLI discovers .tabnine/agent/skills and .agents/skills in user and workspace scopes. The workspace .agents alias has highest priority.",
        },
      },
      axm: {
        status: "supported",
        writer: null,
      },
    },
    "mcp-server": {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Tabnine MCP servers are configured in .tabnine/mcp_servers.json and ~/.tabnine/mcp_servers.json.",
        docs: [],
        sources: [
          "https://docs.tabnine.com/main/getting-started/tabnine-agent/mcp-intro-and-setup",
        ],
        scopes: ["user", "project"],
        standardsCompliance: "parity",
        convention: "universal",
        transports: ["stdio", "http", "sse"],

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
        availability: { via: "unknown" },
        vendorStatus: { state: "active" },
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
    hook: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        docs: [],
        scopes: ["user", "project"],
        notes: "Tabnine CLI executes synchronous command hooks from agent settings.",
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".tabnine/agent/settings.json",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "json",
            gitignored: false,
          },
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".tabnine/agent/settings.json",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "json",
            gitignored: false,
          },
        ],
        entryDialect: null,
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "tabnine-cli",
          sources: ["https://docs.tabnine.com/main/getting-started/tabnine-cli/features/hooks"],
          mechanism: ["command-stdin"],
          conditions: ["Tabnine CLI agent settings."],
          limitations: ["Model requests can repeat within a single turn."],
          events: [
            beforeTool("BeforeTool", {
              matcher: regex("run_shell_command"),
              effects: ["deny-call"],
              output: "decision deny or exit 2 prevents dispatch.",
            }),
            afterTool("AfterTool", {
              matcher: regex("run_shell_command"),
              effects: ["add-context"],
              output: "Supply additional context after execution.",
            }),
            nativeEvent("BeforeAgent", "After submission and before planning", {
              input: ["prompt"],
              effects: ["add-context", "deny-request"],
              output: "Add context or deny planning.",
            }),
            nativeEvent("AfterAgent", "After a response", {
              effects: ["retry-response"],
              output: "A rejection requests a retry.",
            }),
            nativeEvent("BeforeModel", "Before a model request"),
            nativeEvent("AfterModel", "After receiving model output"),
            nativeEvent("BeforeToolSelection", "Before the model selects tools"),
            sessionStart("Startup, resume or clear", {
              effects: ["add-context"],
              output: "Supply initial context.",
            }),
            nativeEvent("SessionEnd", "Session closes"),
            nativeEvent("PreCompress", "Before context compression"),
            nativeEvent("Notification", "System notification"),
          ],
        }),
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
      vendorStatus: { state: "active" },
      notes:
        "Tabnine reads guidelines.md files under .tabnine/guidelines and can override the context filename through settings.",
      docs: [],
      sources: ["https://docs.tabnine.com/main/getting-started/tabnine-agent/guidelines"],
      scopes: ["user", "project"],
      standardsCompliance: "parity",
      convention: "vendor",
      kind: "own-file",
      locations: [
        {
          scope: "project",
          root: "project",
          path: "guidelines.md",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: { kind: "always" },
          provenance: { kind: "capability-sources" },
        },
        {
          scope: "project",
          root: "project",
          path: ".tabnine/guidelines",
          shape: "directory",
          role: "additional",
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
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes:
        "Tabnine settings define allowed and excluded tools plus persistent-approval and policy-path controls.",
      docs: [],
      sources: [
        "https://docs.tabnine.com/main/getting-started/tabnine-cli/features/settings/settings-reference",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file"],
      locations: [
        {
          id: "project",
          scope: "project",
          root: "project",
          path: ".tabnine/agent/settings.json",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "capability-sources",
          },
          format: "json",
          gitignored: false,
        },
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".tabnine/agent/settings.json",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "capability-sources",
          },
          format: "json",
          gitignored: false,
        },
      ],
      grammar: {
        style: "glob",
        example: 'tools.allowed: ["shell"]',
        notes: "Allowed and excluded tool lists combine with security and policy-path settings.",
      },
      prerequisites: [],
      cliFlags: [],
    },
    axm: {
      status: "unsupported",
      writer: null,
    },
  },

  profile: {
    identity: {
      product: "Tabnine CLI",
      surface: "Tabnine CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: ["https://docs.tabnine.com/main/getting-started/tabnine-cli/features/agent-skills"],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: mcp-server, subagent, hook, instructions, permissions.",
      ],
      claimScope: "Native and shared skill roots and management commands",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
