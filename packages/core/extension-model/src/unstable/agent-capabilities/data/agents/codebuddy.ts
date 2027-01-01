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
export const codebuddyAgent = {
  id: "codebuddy",
  name: "CodeBuddy",
  vendor: "Tencent Cloud",
  homepage: "https://www.codebuddy.ai/docs",
  interfaces: ["cli", "ide-extension"],
  family: null,
  rootDir: ".codebuddy",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "CodeBuddy documentation",
      url: "https://www.codebuddy.ai/docs/ide/Introduction",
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
          "https://www.codebuddy.ai/docs/ide/Introduction",
          "https://www.codebuddy.ai/docs/cli/skills",
          "https://www.codebuddy.cn/docs/cli/skills",
        ],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".codebuddy/skills",
            shape: "directory",
            role: "primary",
            status: "canonical",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
        ],

        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://www.codebuddy.cn/docs/cli/skills"],
          conditions: [
            "Forked skills require allowUntrustedFrontmatterHooks for these hooks unless bundled with the product.",
          ],
          limitations: [
            "No vendor runtime or AXM writer execution was performed.",
            "Reader paths were not independently rechecked in this review.",
          ],
          claimScope:
            "CodeBuddy registers SKILL.md frontmatter hooks for forked subagents, not inline skills, and removes them when the fork ends.",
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
          "CodeBuddy MCP configs are JSONC and use first-existing-file precedence within each scope; AXM writes the recommended project/user files.",
        docs: [],
        sources: ["https://www.codebuddy.ai/docs/cli/mcp"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "universal",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: {
          variables: "braced",
          defaults: true,
        },

        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".mcp.json",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "jsonc",
            keyPath: ["mcpServers"],
            attribution: "shared",
          },
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".codebuddy/.mcp.json",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "jsonc",
            keyPath: ["mcpServers"],
            attribution: "agent",
          },
        ],

        entryDialect: {
          activationField: {
            required: null,
            accepted: [null],
          },
          stdio: {
            typeField: {
              required: {
                name: "type",
                value: "stdio",
              },
              accepted: [
                {
                  name: "type",
                  value: "stdio",
                },
                null,
              ],
            },
            command: "split",
            envKey: "env",
          },
          remote: {
            typeField: {
              required: {
                name: "type",
                value: {
                  "streamable-http": "http",
                  sse: "sse",
                },
              },
              accepted: [
                {
                  name: "type",
                  value: {
                    "streamable-http": "http",
                    sse: "sse",
                  },
                },
              ],
            },
            urlKey: {
              "streamable-http": "url",
              sse: "url",
            },
            headersKey: "headers",
          },
        },
      },
      axm: {
        status: "supported",
        writer: {
          config: {
            locationIds: ["project", "user"],
          },
        },
      },
    },
    subagent: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: "No industry spec for subagents yet; AXM bridges to the agent's native layout.",
        docs: [],
        sources: ["https://www.codebuddy.ai/docs/cli/sub-agents"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".codebuddy/agents",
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
    hook: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        docs: [],
        scopes: ["user", "project"],
        notes:
          "CodeBuddy Code executes grouped commands or evaluates prompts. Reload the session after changing settings.",
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".codebuddy/settings.json",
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
            keyPath: ["hooks"],
            gitignored: false,
          },
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".codebuddy/settings.json",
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
            keyPath: ["hooks"],
            gitignored: false,
          },
        ],
        entryDialect: {
          serializer: "command-stdin",
          matcherKind: "regex",
          matcherSerialization: "bare",
          timeoutSerialization: "seconds",
          commandNameSerialization: "omit",
        },
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "codebuddy",
          sources: ["https://www.codebuddy.ai/docs/cli/hooks"],
          mechanism: ["command-stdin", "prompt"],
          conditions: ["CodeBuddy Code CLI v1.16 or later."],
          limitations: ["Prompt hooks evaluate a different response contract."],
          tools: { Bash: "shell", Read: "file.read", Edit: "file.modify", Write: "file.modify" },
          events: [
            beforeTool("PreToolUse", {
              matcher: regex("Write|Edit"),
              effects: ["grant-approval", "deny-call", "ask-approval"],
              output:
                "hookSpecificOutput.permissionDecision grants, denies or asks for approval. Allow bypasses permission checks.",
              failure: { abnormalTermination: "proceed" },
            }),
            afterTool("PostToolUse", {
              matcher: regex("Write|Edit"),
              coverage: "partial",
              effects: ["add-context", "replace-result"],
              output:
                "updatedToolOutput replaces built-in or MCP results. additionalContext appends to the resulting content.",
              limitations: ["Only successful calls."],
            }),
            promptSubmit({
              effects: ["add-context", "deny-request"],
              output:
                "continue false blocks processing and displays the reason to the sender. additionalContext augments a prompt.",
              limitations: [
                "Excludes internal commands. Attachment handling on denial is unverified.",
              ],
            }),
            sessionStart("Startup, resume, clear or compact", {
              matcher: regex("startup"),
              effects: ["add-context"],
              output: "Return plain stdout or hookSpecificOutput.additionalContext.",
            }),
            nativeEvent("SessionEnd", "Session terminates", { matcher: regex("logout") }),
            stop({
              participants: "root",
              effects: ["request-continuation"],
              output: "continue false and a reason asks the agent to keep working.",
            }),
            nativeEvent("SubagentStop", "Subagent task completes", {
              participants: "subagent",
              effects: ["request-continuation"],
              output: "continue false asks the subagent to keep working.",
            }),
            nativeEvent("PreCompact", "Before context compaction", {
              matcher: regex("manual|auto"),
            }),
            nativeEvent("PostCompact", "Successful compaction completes"),
            nativeEvent("Notification", "Permission or idle reminder"),
          ],
        }),
      },
      axm: {
        status: "supported",
        writer: {
          locationIds: ["user", "project"],

          eventMap: "native.events",
        },
      },
    },
  },
  instructions: {
    native: {
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes:
        "CodeBuddy loads CODEBUDDY.md plus nested .codebuddy/rules instruction files and supports @path imports.",
      docs: [],
      sources: ["https://www.codebuddy.ai/docs/cli/memory"],
      scopes: ["user", "project"],
      standardsCompliance: "none",
      convention: "vendor",
      kind: "own-file",
      locations: [
        {
          scope: "project",
          root: "project",
          path: "CODEBUDDY.md",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: { kind: "always" },
          provenance: { kind: "capability-sources" },
        },
        {
          scope: "project",
          root: "project",
          path: ".codebuddy/rules",
          shape: "directory",
          role: "additional",
          status: "canonical",
          applicability: { kind: "always" },
          provenance: { kind: "capability-sources" },
        },
      ],
      nestedDiscovery: true,
      importSyntax: "at-path",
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
        "CodeBuddy permissions support allow/ask/deny rules in settings.json plus CLI permission flags. Bash rules are prefix-style and can include :* suffixes.",
      docs: [],
      sources: [
        "https://www.codebuddy.ai/docs/cli/settings",
        "https://www.codebuddy.ai/docs/cli/cli-reference",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "project",
          scope: "project",
          root: "project",
          path: ".codebuddy/settings.json",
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
          path: ".codebuddy/settings.local.json",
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
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".codebuddy/settings.json",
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
        style: "tool-call",
        example: "Bash(axm:*)",
        notes:
          "Rules live in permissions.allow/ask/deny arrays; Bash patterns use prefix matching.",
      },
      prerequisites: [],
      cliFlags: [
        {
          flag: "--dangerously-skip-permissions",
          note: "Bypasses CodeBuddy Code permission prompts.",
        },
      ],
    },
    axm: {
      status: "supported",
      writer: {
        grants: {
          shell: {
            destination: { kind: "location", locationId: "project" },
            patch: {
              permissions: {
                allow: ["Bash(${tool}:*)"],
              },
            },
            template: null,
          },
          filesystem: {
            destination: { kind: "location", locationId: "project" },
            patch: {
              permissions: {
                allow: ["Read(**)", "Write(**)", "Edit"],
              },
            },
            template: null,
          },
        },
      },
    },
  },

  profile: {
    identity: {
      product: "CodeBuddy",
      surface: "CodeBuddy CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: [
        "https://www.codebuddy.ai/docs/cli/hooks",
        "https://www.codebuddy.ai/docs/cli/skills",
      ],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: mcp-server, subagent, instructions, permissions.",
      ],
      claimScope: "CLI lifecycle hooks and skill invocation controls",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
