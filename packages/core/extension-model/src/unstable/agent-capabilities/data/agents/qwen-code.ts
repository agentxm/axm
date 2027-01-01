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
export const qwenCodeAgent = {
  id: "qwen-code",
  name: "Qwen Code",
  vendor: "Alibaba Cloud",
  homepage: "https://qwenlm.github.io/qwen-code-docs/",
  interfaces: ["cli"],
  family: "alibaba",
  rootDir: ".qwen",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "Qwen Code documentation",
      url: "https://qwenlm.github.io/qwen-code-docs/",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".qwen/skills",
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
            path: ".qwen/skills",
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
          sources: ["https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/"],
          conditions: ["Bare mode skips skill discovery and watchers."],
          limitations: ["No vendor runtime or AXM writer execution was performed."],
          claimScope:
            "Qwen Code reads personal ~/.qwen/skills. /learn creates project skills under .qwen/skills; Auto Skill maintenance targets generated project skills, not personal skills.",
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
        notes: null,
        docs: [],
        sources: ["https://qwenlm.github.io/qwen-code-docs/en/users/features/mcp/"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "universal",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: {
          variables: "braced",
          defaults: false,
        },

        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".qwen/settings.json",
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
            id: "project",
            scope: "project",
            root: "project",
            path: ".qwen/settings.json",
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
            accepted: [null],
          },
          stdio: {
            typeField: { required: null, accepted: [null] },
            command: "split",
            envKey: "env",
          },
          remote: {
            typeField: { required: null, accepted: [null] },
            urlKey: {
              "streamable-http": "httpUrl",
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
            locationIds: ["user", "project"],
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
        sources: ["https://qwenlm.github.io/qwen-code-docs/en/users/features/sub-agents/"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".qwen/agents",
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
          "Qwen Code executes named commands, HTTP and prompt handlers. The SDK also accepts functions.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".qwen/settings.json",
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
            id: "project",
            scope: "project",
            root: "project",
            path: ".qwen/settings.json",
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
          maxTimeoutMs: 999000,
          commandNameSerialization: "manifest",
        },
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "qwen-code",
          sources: [
            "https://qwenlm.github.io/qwen-code-docs/en/users/features/hooks/",
            "https://github.com/QwenLM/qwen-code/blob/2f9fa27f5b9351a2566166211b2e773dcc3c6642/packages/core/src/hooks/hook-timeout.ts",
            "https://github.com/QwenLM/qwen-code/blob/2f9fa27f5b9351a2566166211b2e773dcc3c6642/packages/core/src/hooks/hookAggregator.ts",
            "https://github.com/QwenLM/qwen-code/blob/2f9fa27f5b9351a2566166211b2e773dcc3c6642/packages/core/src/hooks/hookRunner.ts",
            "https://github.com/QwenLM/qwen-code/blob/2f9fa27f5b9351a2566166211b2e773dcc3c6642/packages/core/src/hooks/types.ts",
          ],
          mechanism: ["command-stdin", "http", "prompt", "raw"],
          conditions: ["Synchronous commands with default failure handling."],
          limitations: [
            "Timeout values of 1000 or higher are interpreted as legacy milliseconds. SDK functions have a separate protocol.",
          ],
          tools: {
            run_shell_command: "shell",
            read_file: "file.read",
            write_file: "file.modify",
            edit: "file.modify",
            web_fetch: "web.fetch",
            web_search: "web.search",
          },
          events: [
            beforeTool("PreToolUse", {
              matcher: regex("run_shell_command"),
              input: ["tool_name", "tool_input", "tool_use_id"],
              effects: [
                "deny-call",
                "grant-approval",
                "ask-approval",
                "rewrite-input",
                "add-context",
              ],
              output:
                "permissionDecision requests a disposition. updatedInput replaces the arguments. additionalContext accompanies the result.",
              precedence:
                "Deny wins over ask, then allow. Sequential handlers receive prior replacements.",
              failure: { timeout: "proceed", abnormalTermination: "proceed" },
              limitations: [
                "Managed tool runtimes and fixed-policy orchestrator calls reject replacements. Ask depends on the UI.",
              ],
            }),
            afterTool("PostToolUse", {
              matcher: regex("run_shell_command"),
              coverage: "partial",
              input: ["tool_name", "tool_input", "tool_use_id", "tool_response"],
              effects: ["add-context", "replace-result"],
              output:
                "updatedToolOutput replaces model-visible content. additionalContext supplies feedback.",
              limitations: [
                "Successful calls only. Display data can differ from the model result.",
              ],
            }),
            nativeEvent("PostToolUseFailure", "Tool call failed", {
              matcher: regex("run_shell_command"),
              input: ["tool_name", "error"],
              effects: ["add-context"],
              output: "additionalContext accompanies failure feedback.",
            }),
            nativeEvent("PostToolBatch", "Tool batch completes"),
            permissionRequest({
              matcher: regex("run_shell_command"),
              effects: ["grant-approval", "deny-approval", "rewrite-input"],
              output:
                "decision.behavior requests a disposition and updatedInput replaces arguments.",
              precedence: "Deny overrides allow.",
            }),
            nativeEvent("PermissionDenied", "After automatic permission denial"),
            promptSubmit({
              effects: ["add-context", "deny-request"],
              output:
                "decision block or deny rejects a prompt. additionalContext becomes a separate tagged message part.",
              limitations: [
                "Includes cross-session requests. submitted_prompt availability varies with the client.",
              ],
            }),
            nativeEvent("UserPromptExpansion", "After expansion and before forwarding a prompt"),
            sessionStart("Startup, resume, clear, compact or branch", {
              matcher: regex("startup"),
              effects: ["add-context"],
              output: "Plain stdout or additionalContext supplies session context.",
            }),
            nativeEvent("SessionEnd", "Session ends"),
            nativeEvent("SessionDelete", "Session deleted"),
            stop({
              effects: ["request-continuation"],
              output: "Blocking with feedback asks Qwen to keep working.",
              precedence: "stopReason takes precedence over reason.",
            }),
            nativeEvent("StopFailure", "Turn fails"),
            nativeEvent("SubagentStart", "Subagent starts", { participants: "subagent" }),
            nativeEvent("SubagentStop", "Subagent stops", { participants: "subagent" }),
            nativeEvent("Notification", "Notification emitted"),
            nativeEvent("MessageDisplay", "Message displayed"),
            nativeEvent("PreCompact", "Before compaction", { matcher: regex("manual|auto") }),
            nativeEvent("PostCompact", "After compaction", { matcher: regex("manual|auto") }),
            nativeEvent("TodoCreated", "Item created"),
            nativeEvent("TodoCompleted", "Item completed"),
            nativeEvent("InstructionsLoaded", "Instructions loaded"),
            nativeEvent("FileChanged", "Watched file changed"),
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
        "Qwen Code loads QWEN.md from the project root and ~/.qwen/QWEN.md, and also reads AGENTS.md when present. AXM targets the universal AGENTS.md convention for project rules.",
      docs: [],
      sources: ["https://qwenlm.github.io/qwen-code-docs/en/users/features/memory/"],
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
        "Qwen Code grades tool access through a Claude Code-style permissions block with allow/ask/deny rule arrays. The legacy tools.allowed and tools.exclude keys are deprecated and migrate into permissions on first load; tools.approvalMode still sets the coarse default mode.",
      docs: [],
      sources: [
        "https://qwenlm.github.io/qwen-code-docs/en/users/configuration/settings/",
        "https://qwenlm.github.io/qwen-code-docs/en/users/features/approval-mode/",
        "https://qwenlm.github.io/qwen-code-docs/en/developers/tools/shell/",
        "https://qwenlm.github.io/qwen-code-docs/en/users/features/mcp/",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".qwen/settings.json",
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
          path: ".qwen/settings.json",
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
        example: "Bash(axm *)",
        notes:
          "Tool(pattern) rules sorted into permissions.allow, permissions.ask, and permissions.deny; deny wins over ask over allow. Approval modes are plan/default/auto-edit/auto/yolo set by tools.approvalMode (Default is surfaced as 'Ask Permissions'; the value stays 'default').\n",
      },
      prerequisites: [],
      cliFlags: [],
    },
    axm: {
      status: "supported",
      writer: {
        grants: {
          shell: {
            destination: { kind: "location", locationId: "user" },
            patch: {
              permissions: {
                allow: ["Bash(${tool} *)"],
              },
            },
            template: null,
          },
          filesystem: {
            destination: { kind: "location", locationId: "user" },
            patch: {
              permissions: {
                allow: ["Read(${workspaceRoot}/**)", "Edit(${workspaceRoot}/**)"],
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
      product: "Qwen Code",
      surface: "Qwen Code CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: ["https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/"],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: mcp-server, subagent, hook, instructions, permissions.",
      ],
      claimScope: "Project and user skills, learning and reload behavior",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
