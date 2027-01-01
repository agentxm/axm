import {
  reviewedHooks,
  regex,
  nativeEvent,
  beforeTool,
  afterTool,
  sessionStart,
  promptSubmit,
  stop,
} from "../hook-events.js";
import type { Agent } from "../../schema.js";
export const droidAgent = {
  id: "droid",
  name: "Droid",
  vendor: "Factory",
  homepage: "https://www.factory.ai",
  interfaces: ["cli", "ide-extension"],
  family: null,
  rootDir: ".factory",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "Factory documentation",
      url: "https://docs.factory.ai",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://docs.factory.ai/cli/configuration/skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".factory/skills",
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
        notes: "Factory MCP configuration supports local and remote servers.",
        docs: [],
        sources: ["https://docs.factory.ai/cli/configuration/mcp"],
        scopes: ["user", "project"],
        standardsCompliance: "parity",
        convention: "vendor",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: { variables: "braced", defaults: true },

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
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: "Factory custom droids are Markdown files under .factory/droids.",
        docs: [],
        sources: [
          "https://docs.factory.ai/cli/configuration/custom-droids",
          "https://docs.factory.com/harness/subagents",
        ],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".factory/droids",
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
            path: ".factory/droids",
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
          sources: ["https://docs.factory.com/harness/subagents"],
          conditions: [],
          limitations: [
            "No vendor runtime or AXM writer execution was performed.",
            "Subagents do not spawn further subagents or use AskUser.",
          ],
          claimScope:
            "Factory CLI scans the top level of project and personal .factory/droids for Markdown definitions with YAML frontmatter and a system prompt.",
        },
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
        notes:
          "Droid uses direct event maps in hooks.json and grouped entries in settings. Organization policy can limit which handlers execute.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".factory/hooks.json",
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
            keyPath: [],
          },
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".factory/hooks.json",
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
            keyPath: [],
          },
          {
            scope: "user",
            root: "home",
            path: ".factory/settings.json",
            shape: "file",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            id: "user-settings",
            format: "json",
            keyPath: [],
            attribution: "agent",
          },
          {
            scope: "project",
            root: "project",
            path: ".factory/settings.json",
            shape: "file",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            id: "project-settings",
            format: "json",
            keyPath: [],
            attribution: "agent",
          },
          {
            scope: "project",
            root: "project",
            path: ".factory/settings.local.json",
            shape: "file",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            id: "project-local-settings",
            format: "json",
            keyPath: [],
            attribution: "agent",
          },
        ],
        entryDialect: null,
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "droid",
          sources: ["https://docs.factory.ai/harness/hooks"],
          mechanism: ["command-stdin"],
          conditions: [
            "Default failure handling. Script tool nested-call rules apply from CLI 1.26.0.",
          ],
          limitations: ["The native onFailure option changes failure handling."],
          tools: {
            Execute: "shell",
            Create: "file.modify",
            Edit: "file.modify",
            ApplyPatch: "file.modify",
          },
          events: [
            beforeTool("PreToolUse", {
              coverage: "partial",
              matcher: regex("Execute"),
              effects: [
                "deny-call",
                "ask-approval",
                "grant-approval",
                "rewrite-input",
                "stop-agent",
              ],
              output:
                "permissionDecision and updatedInput control dispatch. continue false ends the turn.",
              failure: {
                timeout: "proceed",
                launchError: "proceed",
                abnormalTermination: "proceed",
              },
              limitations: [
                "Calls rejected during validation or by an earlier permission rule do not arrive. PreToolUse additionalContext does not reach the model.",
              ],
            }),
            afterTool("PostToolUse", {
              matcher: regex("Execute"),
              effects: ["add-context", "stop-agent"],
              output:
                "Additional context or a blocking reason provides feedback after execution. continue false stops the turn.",
            }),
            promptSubmit({
              coverage: "partial",
              participants: "root",
              effects: ["deny-request", "add-context"],
              output:
                "decision block or continue false returns the prompt to the user. Rewrite attempts block submission.",
            }),
            sessionStart("Session creation, resume or compaction", {
              effects: ["add-context"],
              output: "Plain stdout or additionalContext supplies model context.",
            }),
            nativeEvent("SessionEnd", "Session ends"),
            stop({
              participants: "root",
              effects: ["request-continuation"],
              output: "decision block and a reason ask the agent to continue.",
              limitations: ["No fixed continuation limit."],
            }),
            nativeEvent("SubagentStop", "Subagent attempts to finish", {
              participants: "subagent",
              effects: ["request-continuation"],
              output: "A block requests another subagent attempt.",
            }),
            nativeEvent("Notification", "Approval, elicitation or idle notification"),
            nativeEvent("PreCompact", "Before compaction", {
              matcher: regex("manual|auto"),
              limitations: ["Manual compaction can be blocked. Automatic compaction cannot."],
            }),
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
      sources: ["https://docs.factory.ai/cli/configuration/agents-md"],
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
      nestedDiscovery: true,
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
        "Factory layers command allow, deny, and block lists; blocklist rules take precedence over denylist and allowlist rules.",
      docs: [],
      sources: [
        "https://docs.factory.ai/cli/configuration/settings",
        "https://docs.factory.ai/cli/droid-exec/overview",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".factory/settings.json",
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
          id: "project",
          scope: "project",
          root: "project",
          path: ".factory/settings.json",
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
        style: "prefix",
        example: 'commandAllowlist: ["git status", "ls"]',
        notes:
          "Command-prefix allow, deny, and block lists are matched after program resolution to prevent path-based bypasses.",
      },
      prerequisites: [],
      cliFlags: [
        { flag: "--auto <low|medium|high>", note: "Selects the automation level." },
        { flag: "--skip-permissions-unsafe", note: "Bypasses permission checks." },
        { flag: "--enabled-tools <ids>", note: "Restricts the enabled tool set." },
        { flag: "--disabled-tools <ids>", note: "Disables selected tools." },
      ],
    },
    axm: {
      status: "unsupported",
      writer: null,
    },
  },

  profile: {
    identity: {
      product: "Droid",
      surface: "Factory Droid shared harness; CLI configuration",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: [
        "https://docs.factory.ai/harness/hooks",
        "https://docs.factory.ai/harness/subagents",
      ],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: skill, mcp-server, instructions, permissions.",
      ],
      claimScope: "Hook configuration and custom droids",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
