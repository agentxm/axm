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

export const kimiCliAgent = {
  id: "kimi-cli",
  name: "Kimi Code CLI",
  vendor: "Moonshot AI",
  homepage: "https://www.kimi.com/code/docs/en/kimi-code-cli/",
  interfaces: ["cli"],
  family: "moonshot",
  profile: {
    identity: {
      product: "Kimi Code",
      surface: "CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: ["https://www.kimi.com/code/docs/en/kimi-code/whats-new.html"],
      conditions: [],
      limitations: [
        "Recent releases and remote/web features reviewed. Existing local definition paths retain their earlier evidence; remote session access is not a distinct writer.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".kimi-code",
  lifecycle: {
    state: "active",
  },
  detection: {
    project: {
      markers: [],
    },
    user: {
      markers: [
        {
          kind: "dir",
          path: "~/.kimi-code",
          signal: "definitive",
          note: null,
        },
      ],
    },
  },
  docs: [
    {
      label: "Kimi Code CLI documentation",
      url: "https://www.kimi.com/code/docs/en/kimi-code-cli/",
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
        notes:
          "Kimi Code discovers skills from Kimi-specific and cross-tool directories; AXM writes the universal .agents/skills location.",
        docs: [],
        sources: ["https://www.kimi.com/code/docs/en/kimi-code-cli/customization/skills.html"],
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
        notes: null,
        docs: [],
        sources: ["https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp.html"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "universal",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: {
          variables: "none",
          defaults: false,
        },
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".kimi-code/mcp.json",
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
            keyPath: ["mcpServers"],
            attribution: "agent",
          },
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".kimi-code/mcp.json",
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
            keyPath: ["mcpServers"],
            attribution: "agent",
          },
        ],
        entryDialect: {
          activationField: {
            required: null,
            accepted: [
              {
                name: "enabled",
                enabled: true,
                disabled: false,
              },
              null,
            ],
          },
          stdio: {
            typeField: {
              required: null,
              accepted: [null],
            },
            command: "split",
            envKey: "env",
          },
          remote: {
            typeField: {
              required: {
                name: "transport",
                value: {
                  "streamable-http": "http",
                  sse: "sse",
                },
              },
              accepted: [
                null,
                {
                  name: "transport",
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
            bearerTokenEnvKey: "bearerTokenEnvVar",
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
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes:
          "Kimi Code recursively discovers Markdown custom agents with YAML frontmatter and can delegate to them as subagents.",
        docs: [],
        sources: ["https://www.kimi.com/code/docs/en/kimi-code-cli/customization/agents.html"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".kimi-code/agents",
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
    hook: {
      native: {
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        docs: [],
        scopes: ["user"],
        notes:
          "Kimi Code CLI uses TOML command entries with regular expressions. Event targets differ for messages, tools and task lifecycle changes.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".kimi-code/config.toml",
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
          protocol: "kimi-cli",
          sources: [
            "https://www.kimi.com/code/docs/en/kimi-code-cli/customization/hooks.html",
            "https://github.com/MoonshotAI/kimi-cli/blob/9ab1286b8fe4e6bcd116949a27ce5e0ac3389c82/src/kimi_cli/hooks/events.py",
            "https://github.com/MoonshotAI/kimi-cli/blob/9ab1286b8fe4e6bcd116949a27ce5e0ac3389c82/src/kimi_cli/hooks/runner.py",
          ],
          mechanism: ["command-stdin"],
          conditions: ["CLI TOML hooks."],
          limitations: [
            "The published reference describes more events and rewrite behavior than the reviewed open-source runner. Confirm the installed version.",
          ],
          events: [
            beforeTool("PreToolUse", {
              matcher: regex("Bash"),
              input: ["tool_name", "tool_input", "tool_call_id"],
              effects: ["deny-call", "rewrite-input"],
              output:
                "Exit 2 or deny prevents a call before permission checks. updatedInput replaces arguments.",
              precedence: "Block wins. The last valid rewrite in configuration order applies.",
              failure: {
                missingExecutable: "proceed",
                launchError: "proceed",
                timeout: "proceed",
                abnormalTermination: "proceed",
              },
            }),
            afterTool("PostToolUse", {
              matcher: regex("Bash"),
              input: ["tool_name", "tool_input", "tool_call_id", "tool_output"],
              coverage: "partial",
              effects: ["replace-result"],
              output: "updatedToolOutput replaces successful tool output.",
              precedence: "Last valid replacement wins.",
            }),
            nativeEvent("PostToolUseFailure", "Failed or blocked tool call", {
              matcher: regex("Bash"),
              input: ["tool_name", "tool_input", "tool_call_id", "error"],
            }),
            permissionRequest({ matcher: regex("Bash") }),
            nativeEvent("PermissionResult", "After approval completes", { matcher: regex("Bash") }),
            promptSubmit({
              matcher: regex("^review", "Matches prompt text."),
              effects: ["deny-request", "add-context"],
              output: "Exit 2 blocks. Returned text can append context.",
            }),
            nativeEvent("UserPromptQueued", "Message queued during an active turn"),
            nativeEvent("TurnStarted", "Turn begins"),
            stop({
              effects: ["request-continuation"],
              output: "Blocking asks the host to continue.",
            }),
            nativeEvent("StopFailure", "Turn fails"),
            nativeEvent("Interrupt", "Turn interrupted by the user"),
            sessionStart("Startup or resume", {
              matcher: regex("startup"),
              effects: ["add-context"],
              output: "additionalContext supplies context.",
            }),
            nativeEvent("SessionEnd", "Session closed"),
            nativeEvent("SessionHeartbeat", "While session is active", {
              frequency: "Every 60 seconds when configured",
            }),
            nativeEvent("TaskStarted", "Background task starts"),
            nativeEvent("SubagentStart", "Subagent starts", { participants: "subagent" }),
            nativeEvent("SubagentStop", "Subagent succeeds", { participants: "subagent" }),
            nativeEvent("PreCompact", "Before context compaction", {
              matcher: regex("manual|auto"),
            }),
            nativeEvent("PostCompact", "After context compaction", {
              matcher: regex("manual|auto"),
            }),
            nativeEvent("Notification", "Background task status changes"),
          ],
        }),
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "AXM's grouped hook serializer cannot emit Kimi Code's flat TOML hook arrays.",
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
      notes:
        "Kimi Code loads AGENTS.md from project and Kimi-specific or cross-tool user locations.",
      docs: [],
      sources: ["https://www.kimi.com/code/docs/en/kimi-code-cli/customization/agents.html"],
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
        "Kimi Code loads ordered allow, deny, and ask rules from its user configuration; invocation flags can still apply coarse session modes.",
      docs: [],
      sources: ["https://www.kimi.com/code/docs/en/kimi-code-cli/configuration/config-files"],
      scopes: ["user"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".kimi-code/config.toml",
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
        example: 'decision = "allow"; pattern = "Bash(axm *)"',
        notes:
          "Rules are ordered [[permission.rules]] tables whose first matching ToolName or ToolName(argument-pattern) rule wins.",
      },
      prerequisites: [],
      cliFlags: [
        {
          flag: "--yolo",
          note: "Auto-approves all tool calls; aliased as --yes and --auto-approve.",
        },
        {
          flag: "--afk",
          note: "Auto-approves tool calls and auto-dismisses AskUserQuestion.",
        },
      ],
    },
    axm: {
      status: "unsupported",
      writer: null,
      reason: "AXM does not serialize ordered TOML array-of-table permission rules.",
    },
  },
} as const satisfies Agent;
