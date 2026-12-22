import {
  reviewedHooks,
  regex,
  nativeEvent,
  beforeTool,
  afterTool,
  sessionStart,
  promptSubmit,
  permissionRequest,
  stop,
} from "../hook-events.js";
import type { Agent } from "../../schema.js";

export const continueAgent = {
  id: "continue",
  name: "Continue",
  vendor: "Continue",
  homepage: "https://www.continue.dev",
  interfaces: ["ide-extension", "cli"],
  family: null,
  profile: {
    identity: {
      product: "Continue",
      surface: "IDE and CLI",
      edition: null,
      ownership: {
        company: "Continue",
        parentCompany: "Cursor",
        sources: ["https://continue.dev", "https://github.com/continuedev"],
      },
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: ["https://continue.dev", "https://github.com/continuedev"],
      conditions: [],
      limitations: [
        "Acquisition by Cursor reviewed. Acquisition alone does not establish a shutdown date or retirement of every surface.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".continue",
  lifecycle: {
    state: "active",
  },
  detection: {
    project: {
      markers: [],
    },
    user: {
      markers: [],
    },
  },
  docs: [
    {
      label: "Continue documentation",
      url: "https://docs.continue.dev",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes: null,
        docs: [],
        sources: ["https://docs.continue.dev"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".continue/skills",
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
      },
      axm: {
        status: "supported",
        writer: null,
      },
    },
    "mcp-server": {
      native: {
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes:
          "Continue agent-mode tools include MCP servers configured as tools in Continue config. AXM does not currently write Continue's YAML/config package format.",
        docs: [],
        sources: [
          "https://docs.continue.dev/guides/configuring-models-rules-tools",
          "https://docs.continue.dev/reference/config",
        ],
        scopes: ["user", "project"],
        standardsCompliance: "partial",
        convention: "vendor",
        transports: ["stdio", "http", "sse"],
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
        reason: "AXM has not implemented a Continue MCP config writer.",
      },
    },
    subagent: {
      native: {
        availability: {
          via: "unknown",
        },
        vendorStatus: {
          state: "active",
        },
        notes: "No scoped primary-source evidence establishes absence of this capability.",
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
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        docs: [],
        scopes: ["user", "project"],
        notes:
          "Continue CLI source declares lifecycle events. Its runner executes command and HTTP handlers and skips prompt and agent declarations.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".continue/settings.json",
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
            path: ".continue/settings.json",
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
            id: "project-additional-1",
            scope: "project",
            root: "project",
            path: ".continue/settings.local.json",
            shape: "file",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "json",
            gitignored: true,
          },
        ],
        entryDialect: null,
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "continue",
          sources: [
            "https://github.com/continuedev/continue/blob/5522c6f44ca0ac3528b37244818fbfa39b5af470/extensions/cli/src/hooks/hookRunner.ts",
            "https://github.com/continuedev/continue/blob/5522c6f44ca0ac3528b37244818fbfa39b5af470/extensions/cli/src/hooks/types.ts",
          ],
          mechanism: ["command-stdin", "http"],
          conditions: ["CLI implementation source."],
          limitations: [
            "Declared event types and runner outcomes do not establish every caller's behavior.",
          ],
          events: [
            beforeTool("PreToolUse", {
              matcher: regex("Bash"),
              effects: ["deny-call", "rewrite-input"],
              output:
                "permissionDecision deny sets the blocked result. updatedInput supplies the replacement.",
              precedence: "A blocking result sets the aggregate blocked flag.",
            }),
            afterTool("PostToolUse", {
              matcher: regex("Bash"),
              coverage: "partial",
              limitations: ["Failed calls have their own event."],
            }),
            nativeEvent("PostToolUseFailure", "Tool failure", { matcher: regex("Bash") }),
            permissionRequest({
              matcher: regex("Bash"),
              effects: ["deny-approval"],
              output: "decision.behavior deny blocks approval.",
            }),
            promptSubmit({}),
            sessionStart("Startup, resume, clear or compact", { matcher: regex("startup") }),
            nativeEvent("SessionEnd", "Session ends"),
            stop({}),
            nativeEvent("SubagentStart", "Subagent starts", { participants: "subagent" }),
            nativeEvent("SubagentStop", "Subagent stops", { participants: "subagent" }),
            nativeEvent("PreCompact", "Before compaction"),
            nativeEvent("Notification", "Notification dispatched"),
            nativeEvent("ConfigChange", "Configuration changes"),
            nativeEvent("TeammateIdle", "Teammate idle"),
            nativeEvent("TaskCompleted", "Task completed"),
            nativeEvent("WorktreeCreate", "Worktree creation"),
            nativeEvent("WorktreeRemove", "Worktree removal"),
          ],
        }),
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "Continue CLI exposes command and HTTP handlers. AXM has no verified writer.",
      },
    },
  },
  instructions: {
    native: {
      availability: {
        via: "native",
      },
      vendorStatus: {
        state: "active",
      },
      notes: "Uses a vendor rule directory under the AGENTS.md-governed rule umbrella.",
      docs: [],
      sources: ["https://docs.continue.dev/guides/configuring-models-rules-tools"],
      scopes: ["user", "project"],
      standardsCompliance: "partial",
      convention: "vendor",
      kind: "rules-dir",
      locations: [
        {
          scope: "project",
          root: "project",
          path: ".continue/rules",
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
      availability: {
        via: "native",
      },
      vendorStatus: {
        state: "active",
      },
      notes:
        "The Continue CLI sorts tool patterns into allow, ask, and exclude lists in a user-scoped permissions.yaml that the TUI writes as approvals are granted; there is no project-scoped permission file.",
      docs: [],
      sources: ["https://docs.continue.dev/cli/tool-permissions"],
      scopes: ["user"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".continue/permissions.yaml",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "capability-sources",
          },
          format: "yaml",
          gitignored: false,
        },
      ],
      grammar: {
        style: "glob",
        example: "Bash(axm *)",
        notes:
          "Tool(pattern) entries under allow, ask, or exclude; the argument pattern is a glob, as in Write(**/*.ts).",
      },
      prerequisites: [],
      cliFlags: [
        {
          flag: "--auto",
          note: "Allows every tool for the session; not tool-scoped.",
        },
        {
          flag: "--readonly",
          note: "Restricts the session to read-only tools.",
        },
        {
          flag: "--allow",
          note: "Adds a session allow rule for one tool pattern.",
        },
      ],
    },
    axm: {
      status: "unsupported",
      writer: null,
      reason:
        "permissions.yaml is owned by the Continue TUI and AXM has no writer for its YAML permission grammar.",
    },
  },
} as const satisfies Agent;
