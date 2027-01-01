import {
  reviewedHooks,
  regex,
  nativeEvent,
  beforeTool,
  afterTool,
  promptSubmit,
  stop,
} from "../hook-events.js";
import type { Agent } from "../../schema.js";
export const openhandsAgent = {
  id: "openhands",
  name: "OpenHands",
  vendor: "All Hands AI",
  homepage: "https://www.openhands.dev",
  interfaces: ["cli"],
  family: null,
  rootDir: ".openhands",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "OpenHands documentation",
      url: "https://docs.openhands.dev",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://docs.openhands.dev/overview/skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "universal",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".agents/skills",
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
            path: ".openhands/skills",
            shape: "directory",
            role: "additional",
            status: "deprecated",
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
            path: ".openhands/microagents",
            shape: "directory",
            role: "additional",
            status: "deprecated",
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
          sources: ["https://docs.openhands.dev/overview/skills"],
          conditions: [],
          limitations: ["No vendor runtime or AXM writer execution was performed."],
          claimScope:
            "OpenHands recommends .agents/skills/<name>/SKILL.md and continues to support legacy .openhands/skills and .openhands/microagents directories.",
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
          "OpenHands stores MCP servers under mcpServers in ~/.openhands/mcp.json and manages them through the openhands mcp CLI.",
        docs: [],
        sources: [
          "https://docs.openhands.dev/sdk/guides/mcp",
          "https://docs.openhands.dev/openhands/usage/cli/mcp-servers",
        ],
        scopes: ["user"],
        standardsCompliance: "parity",
        convention: "vendor",
        transports: ["stdio", "http", "sse"],

        locations: [],

        entryDialect: null,
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "AXM has not implemented an OpenHands MCP writer.",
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
        scopes: ["project"],
        notes:
          "OpenHands reads repository hook files using snake_case or PascalCase keys. The SDK uses an event_type field.",
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".openhands/hooks.json",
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
          protocol: "openhands",
          sources: [
            "https://docs.openhands.dev/openhands/usage/customization/hooks",
            "https://github.com/OpenHands/software-agent-sdk/blob/3c9210e89d1037d7371681409e040a0b59a7f252/openhands-sdk/openhands/sdk/hooks/executor.py",
            "https://github.com/OpenHands/software-agent-sdk/blob/3c9210e89d1037d7371681409e040a0b59a7f252/openhands-sdk/openhands/sdk/hooks/types.py",
          ],
          mechanism: ["command-stdin"],
          conditions: ["Repository command hooks."],
          limitations: [
            "SDK prompt and agent execution paths do not establish support in the documented command-only file format.",
          ],
          tools: { terminal: "shell" },
          events: [
            beforeTool("PreToolUse", {
              matcher: regex("/terminal|browser/", "Also accepts a literal name or wildcard."),
              effects: ["deny-call"],
              output: "Exit 2 or decision deny prevents execution.",
              failure: { abnormalTermination: "proceed" },
            }),
            afterTool("PostToolUse", { matcher: regex("/terminal|browser/") }),
            promptSubmit({
              input: ["message"],
              effects: ["add-context", "deny-request"],
              output: "A blocking result prevents processing. Additional text can supply context.",
            }),
            stop({
              input: ["event_type", "session_id"],
              effects: ["request-continuation"],
              output: "A blocking result asks the agent to keep working.",
            }),
            nativeEvent("SessionStart", "Conversation begins"),
            nativeEvent("SessionEnd", "Conversation ends"),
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
      notes: null,
      docs: [],
      sources: ["https://docs.openhands.dev/overview/skills"],
      scopes: ["project"],
      standardsCompliance: "full",
      convention: "universal",
      kind: "agents-md",
      locations: [
        {
          scope: "project",
          root: "project",
          path: "AGENTS.md",
          shape: "file",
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
      status: "supported",
      writer: null,
    },
  },
  permissions: {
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

  profile: {
    identity: {
      product: "OpenHands",
      surface: "OpenHands agent; reviewed skill contract",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: ["https://docs.openhands.dev/overview/skills"],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: mcp-server, subagent, hook, instructions, permissions.",
      ],
      claimScope: "Canonical and legacy skill paths",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
