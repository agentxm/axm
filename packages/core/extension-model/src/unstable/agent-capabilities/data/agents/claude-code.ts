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

export const claudeCodeAgent = {
  id: "claude-code",
  name: "Claude Code",
  vendor: "Anthropic",
  homepage: "https://claude.com/product/claude-code",
  interfaces: ["cli", "ide-extension"],
  family: "anthropic",
  profile: {
    identity: {
      product: "Claude Code",
      surface: "Terminal, IDE, desktop and cloud",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: ["https://code.claude.com/docs/en/hooks"],
      conditions: [],
      limitations: [
        "Hook mechanisms reviewed across documented surfaces. AXM currently writes command handlers; other handlers do not inherit AXM support.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".claude",
  targeting: {
    extends: null,
    capabilities: {
      "structured-input": {
        grades: ["native"],
        nouns: {
          "tool:structured-input": "AskUserQuestion",
        },
        affordances: {
          "do:ask-structured":
            "Use the AskUserQuestion tool to collect structured input, then STOP and wait for the response.",
        },
      },
    },
  },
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
          path: "~/.claude",
          signal: "definitive",
          note: null,
        },
        {
          kind: "executable",
          name: "claude",
          signal: "definitive",
          note: "CLI on PATH.",
        },
      ],
    },
  },
  docs: [
    {
      label: "Claude Code documentation",
      url: "https://code.claude.com/docs/en/overview",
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
        sources: ["https://code.claude.com/docs/en/skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".claude/skills",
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
            path: ".claude/skills",
            configRootRelativePath: "skills",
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
        sources: ["https://code.claude.com/docs/en/mcp"],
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
            id: "user",
            scope: "user",
            root: "home",
            path: ".claude.json",
            configRootRelativePath: ".claude.json",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
            format: "json",
            keyPath: ["mcpServers"],
            attribution: "agent",
          },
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
            format: "json",
            keyPath: ["mcpServers"],
            attribution: "shared",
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
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes: "No industry spec for subagents yet; AXM bridges to the agent's native layout.",
        docs: [],
        sources: ["https://code.claude.com/docs/en/sub-agents"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".claude/agents",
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
            path: ".claude/agents",
            configRootRelativePath: "agents",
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
        scopes: ["user", "project"],
        notes:
          "Claude Code reads grouped hooks from settings. Tool approval remains subject to permission rules and the current mode.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".claude/settings.json",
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
            configRootRelativePath: "settings.json",
          },
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".claude/settings.json",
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
            id: "project-additional-1",
            scope: "project",
            root: "project",
            path: ".claude/settings.local.json",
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
            keyPath: ["hooks"],
            gitignored: true,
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
          protocol: "claude-code",
          sources: [
            "https://code.claude.com/docs/en/hooks",
            "https://code.claude.com/docs/en/settings",
          ],
          mechanism: ["command-stdin", "http", "prompt", "agent", "mcp"],
          conditions: [
            "Synchronous settings commands with the default failure policy on Linux or macOS.",
          ],
          limitations: [
            "Code Mode, Windows without Git Bash, SDK callbacks and onFailure overrides can change failure handling. Other handler families are inventory only.",
          ],
          tools: {
            Bash: "shell",
            Read: "file.read",
            Write: "file.modify",
            Edit: "file.modify",
            WebFetch: "web.fetch",
            WebSearch: "web.search",
          },
          events: [
            beforeTool("PreToolUse", {
              matcher: regex("Write|Edit"),
              participants: "both",
              input: ["tool_name", "tool_use_id", "tool_input"],
              effects: [
                "deny-call",
                "grant-approval",
                "ask-approval",
                "rewrite-input",
                "add-context",
              ],
              output:
                "hookSpecificOutput.permissionDecision plus optional updatedInput or additionalContext. Exit 2 denies.",
              precedence:
                "Deny overrides defer, ask and allow, in that order. Permission rules still apply.",
              failure: {
                missingExecutable: "proceed",
                launchError: "proceed",
                timeout: "proceed",
                abnormalTermination: "proceed",
                invalidOutput: "proceed",
              },
              limitations: [
                "A hook may request approval or bypass a prompt. A grant is not a portable approval of a rewritten call.",
              ],
            }),
            permissionRequest({
              matcher: regex("Bash"),
              effects: ["grant-approval", "deny-approval", "rewrite-input"],
              output: "hookSpecificOutput.decision.behavior with optional updatedInput.",
              limitations: [
                "Runs only when approval is needed. Non-interactive sessions do not show permission prompts.",
              ],
            }),
            nativeEvent("PermissionDenied", "After automatic permission denial", {
              matcher: regex("Bash"),
            }),
            afterTool("PostToolUse", {
              matcher: regex("Write|Edit"),
              participants: "both",
              coverage: "partial",
              input: ["tool_name", "tool_use_id", "tool_input", "tool_response"],
              effects: ["add-context"],
              output:
                "additionalContext supplies feedback. updatedMCPToolOutput can replace MCP output.",
              precedence: "All additionalContext values are supplied to the model.",
              limitations: ["Only successful calls. Result replacement is limited to MCP."],
            }),
            nativeEvent("PostToolUseFailure", "After a tool failure", {
              matcher: regex("Bash"),
              input: ["tool_name", "tool_input", "tool_use_id", "error"],
              effects: ["add-context"],
              output: "hookSpecificOutput.additionalContext.",
            }),
            nativeEvent(
              "PostToolBatch",
              "When parallel calls resolve before the next model request",
            ),
            promptSubmit({
              effects: ["deny-request", "add-context"],
              output:
                "decision block or exit 2 rejects the submission. additionalContext supplies context.",
              limitations: ["Also delivered on host-initiated turns."],
            }),
            nativeEvent("UserPromptExpansion", "Before a command expansion reaches the model"),
            sessionStart("Startup, resume, clear, fork or compaction", {
              matcher: regex("startup"),
              effects: ["add-context", "change-environment", "start-turn"],
              output:
                "Return context on stdout, persist variables with CLAUDE_ENV_FILE or supply an initial prompt in supported clients and print mode.",
            }),
            nativeEvent("SessionEnd", "When a session terminates", { matcher: regex("logout") }),
            stop({
              canonical: "Stop",
              participants: "root",
              effects: ["request-continuation"],
              output: "decision block with reason or exit 2 requests another attempt.",
              limitations: [
                "The host caps repeated continuation and can end a structured-output turn despite a block. Check stop_hook_active before retrying.",
              ],
            }),
            nativeEvent("StopFailure", "Turn ends with an API error"),
            nativeEvent("Interrupt", "Main conversation interrupted"),
            nativeEvent("SubagentStart", "Subagent spawned", {
              participants: "subagent",
              matcher: regex("Explore"),
              effects: ["add-context"],
              output: "additionalContext is supplied to the subagent.",
            }),
            nativeEvent("SubagentStop", "Subagent completes", {
              participants: "subagent",
              matcher: regex("Explore"),
              effects: ["request-continuation"],
              output: "decision block with reason asks the subagent to continue.",
            }),
            nativeEvent("PreCompact", "Before context compaction", {
              matcher: regex("manual|auto"),
            }),
            nativeEvent("PostCompact", "After context compaction", {
              matcher: regex("manual|auto"),
            }),
            nativeEvent("Notification", "When the host sends a notification", {
              matcher: regex("permission_prompt"),
            }),
            nativeEvent("Setup", "During explicit initialization or maintenance"),
            nativeEvent("PreSkillShellCommand", "Before an injected skill shell command"),
            nativeEvent("TaskCreated", "When creating a task"),
            nativeEvent("TaskCompleted", "When marking a task complete"),
            nativeEvent("TeammateIdle", "Before a team member goes idle"),
            nativeEvent("InstructionsLoaded", "When an instruction file enters context"),
            nativeEvent("CwdChanged", "When the working directory changes"),
            nativeEvent("DirectoryAdded", "When a working directory is added"),
            nativeEvent("ConfigChange", "When a configuration file changes"),
            nativeEvent("FileChanged", "When a watched file changes", {
              matcher: regex("package.json"),
            }),
            nativeEvent("PreModelSwitch", "Before a requested model change"),
            nativeEvent("PostModelSwitch", "After a model change"),
            nativeEvent("Elicitation", "When an MCP server requests input"),
            nativeEvent("ElicitationResult", "Before sending a response to an MCP server"),
          ],
        }),
      },
      axm: {
        status: "supported",
        writer: {
          locationIds: ["user", "project", "project-additional-1"],
          eventMap: "native.events",
        },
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
      notes: "Reads CLAUDE.md, not the AGENTS.md spec filename.",
      docs: [],
      sources: ["https://code.claude.com/docs/en/memory"],
      scopes: ["user", "project"],
      standardsCompliance: "parity",
      convention: "vendor",
      kind: "own-file",
      locations: [
        {
          scope: "project",
          root: "project",
          path: "CLAUDE.md",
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
        {
          scope: "user",
          root: "home",
          path: ".claude/CLAUDE.md",
          configRootRelativePath: "CLAUDE.md",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "sources",
            sources: [
              "https://code.claude.com/docs/en/memory",
              "https://code.claude.com/docs/en/claude-directory",
            ],
          },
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
      availability: {
        via: "native",
      },
      vendorStatus: {
        state: "active",
      },
      notes: null,
      docs: [],
      sources: [
        "https://code.claude.com/docs/en/permissions",
        "https://code.claude.com/docs/en/settings",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".claude/settings.json",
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
          configRootRelativePath: "settings.json",
        },
        {
          id: "project",
          scope: "project",
          root: "project",
          path: ".claude/settings.json",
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
          path: ".claude/settings.local.json",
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
      grammar: {
        style: "tool-call",
        example: "Bash(axm:*)",
        notes:
          "Tool(specifier) with * wildcards. Evaluated deny > ask > allow (first match wins). Settings merge across scopes rather than override.\n",
      },
      prerequisites: [],
      cliFlags: [],
    },
    axm: {
      status: "supported",
      writer: {
        grants: {
          shell: {
            destination: {
              kind: "location",
              locationId: "user",
            },
            patch: {
              permissions: {
                allow: ["Bash(${tool}:*)"],
              },
            },
            template: null,
          },
          filesystem: {
            destination: {
              kind: "location",
              locationId: "user",
            },
            patch: {
              permissions: {
                allow: [
                  "Read(${workspaceRoot}/**)",
                  "Write(${workspaceRoot}/**)",
                  "Edit(${workspaceRoot}/**)",
                ],
              },
            },
            template: null,
          },
        },
      },
    },
  },
} as const satisfies Agent;
