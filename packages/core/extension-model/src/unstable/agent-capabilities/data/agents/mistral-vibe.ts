import { reviewedHooks, nativeEvent, beforeTool, afterTool } from "../hook-events.js";
import type { Agent } from "../../schema.js";
export const mistralVibeAgent = {
  id: "mistral-vibe",
  name: "Mistral Vibe",
  vendor: "Mistral AI",
  homepage: "https://docs.mistral.ai/vibe/code/overview",
  interfaces: ["cli", "ide-extension"],
  family: "mistral",
  rootDir: ".vibe",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "Mistral Vibe documentation",
      url: "https://docs.mistral.ai/vibe/code/overview",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://docs.mistral.ai/vibe/code/cli/skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".vibe/skills",
            shape: "directory",
            role: "primary",
            status: "canonical",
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
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://docs.mistral.ai/vibe/code/cli/mcp-servers"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        transports: ["stdio", "http"],
        mcpEnvExpansion: {
          variables: "none",
          defaults: false,
        },

        locations: [],

        entryDialect: null,
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason:
          "Mistral Vibe stores MCP servers as repeated [[mcp_servers]] TOML array-of-table entries. AXM's generic MCP writer currently serializes keyed server maps and cannot represent that shape without corrupting the configuration.",
      },
    },
    subagent: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Custom definitions are TOML files under project or home .vibe/agents. The default agent type is user-facing; subagents are invoked by delegation, not --agent.",
        docs: [],
        sources: ["https://docs.mistral.ai/vibe/code/cli/agents"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".vibe/agents",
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
            path: ".vibe/agents",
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
        ],

        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://docs.mistral.ai/vibe/code/cli/agents"],
          conditions: [],
          limitations: ["No vendor runtime or AXM writer execution was performed."],
          claimScope:
            "Mistral Vibe loads TOML from project and home .vibe/agents. The default agent_type is agent; subagent is delegation-only.",
        },
      },
      axm: {
        status: "supported",
        writer: null,
      },
    },
    hook: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        docs: [],
        scopes: ["user", "project"],
        notes:
          "Vibe runs commands declared in hooks.toml. The match field can select the tool, agent or notification type.",
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".vibe/hooks.toml",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "toml",
            gitignored: false,
          },
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".vibe/hooks.toml",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "toml",
            gitignored: false,
          },
        ],
        entryDialect: null,
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "mistral-vibe",
          sources: [
            "https://docs.mistral.ai/vibe/code/cli/hooks",
            "https://github.com/mistralai/mistral-vibe/blob/c3b1461b22133d2b6154b2ad0c54ca74c6c6320b/harness/core/src/core/hooks/mod.rs",
          ],
          mechanism: ["command-stdin"],
          conditions: ["Default strict setting."],
          limitations: [
            "Strict mode changes parse errors and runtime failures. Core hook points are distinct from CLI event names.",
          ],
          tools: { "file_system.bash": "shell" },
          events: [
            beforeTool("pre_tool", {
              input: ["tool_name", "tool_call_id", "tool_input"],
              effects: ["deny-call", "rewrite-input"],
              output:
                "decision deny skips dispatch before the permission prompt. hook_specific_output.tool_input replaces and validates arguments.",
              precedence: "First denial skips remaining pre-tool hooks.",
              failure: { timeout: "proceed", invalidOutput: "proceed" },
            }),
            afterTool("post_tool", {
              input: [
                "tool_name",
                "tool_call_id",
                "tool_input",
                "tool_status",
                "tool_output",
                "tool_output_text",
                "tool_error",
              ],
              effects: ["replace-result", "add-context"],
              output:
                "Deny replaces visible text with a reason. additional_context appends feedback.",
              precedence: "Replacement precedes addition. Subsequent handlers see earlier changes.",
              limitations: [
                "Only dispatched calls, including failures. A shell nonzero exit is not necessarily a failed tool call.",
              ],
            }),
            nativeEvent("pre_agent", "Before reading a new turn", {
              participants: "both",
              frequency: "Once per turn",
              effects: ["deny-request"],
              output: "Deny skips input. hide_message can conceal the blocked message.",
            }),
            nativeEvent("pre_llm", "Before each model request"),
            nativeEvent("post_llm", "Before acting on a model response", {
              effects: ["retry-response"],
              output: "Deny discards the response and requests a retry.",
            }),
            nativeEvent("post_agent", "Assistant turn ends with no pending calls", {
              participants: "both",
              effects: ["continue-as-prompt"],
              output: "Deny submits the reason as a user message.",
              limitations: ["Retries share a three-attempt budget."],
            }),
            nativeEvent("notification", "Notification emitted"),
            nativeEvent("session_start", "Session starts"),
            nativeEvent("session_end", "Session ends"),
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
      sources: ["https://docs.mistral.ai/vibe/code/cli/agents"],
      scopes: ["user", "project"],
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
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes:
        "Vibe supports per-tool always/ask policies and Bash allow/deny command rules in layered config files.",
      docs: [],
      sources: ["https://docs.mistral.ai/vibe/code/safety-approvals-permissions"],
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "project",
          scope: "project",
          root: "project",
          path: ".vibe/config.toml",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "capability-sources",
          },
          format: "toml",
          gitignored: false,
        },
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".vibe/config.toml",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "capability-sources",
          },
          format: "toml",
          gitignored: false,
        },
      ],
      grammar: {
        style: "tool-call",
        example: '[tools.bash]\npermission = "ask"',
        notes:
          "Per-tool policy is always or ask; Bash rules additionally allow or deny command patterns.",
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
      product: "Mistral Vibe",
      surface: "Mistral Vibe Code CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: ["https://docs.mistral.ai/vibe/code/cli/agents"],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: skill, mcp-server, hook, instructions, permissions.",
      ],
      claimScope: "TOML custom agents and subagent types",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
