import { reviewedHooks, regex, nativeEvent, beforeTool, afterTool } from "../hook-events.js";
import type { Agent } from "../../schema.js";

export const cursorAgent = {
  id: "cursor",
  name: "Cursor",
  vendor: "Anysphere",
  homepage: "https://cursor.com",
  interfaces: ["ide-extension", "cli"],
  family: "cursor",
  profile: {
    identity: {
      product: "Cursor",
      surface: "Desktop IDE and CLI",
      edition: null,
      ownership: {
        company: "Anysphere",
        parentCompany: "SpaceX",
        sources: ["https://cursor.com/blog/joining-spacex"],
      },
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: ["https://cursor.com/blog/joining-spacex"],
      conditions: [],
      limitations: [
        "Parent-company acquisition reviewed; the product/operator identity is distinct from parent and model provider. Existing capability paths were not all re-exercised.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".cursor",
  lifecycle: {
    state: "active",
  },
  detection: {
    project: {
      markers: [
        {
          kind: "file",
          path: "AGENTS.md",
          signal: "ambiguous",
          note: "Shared instruction filename used by multiple agents.",
        },
      ],
    },
    user: {
      markers: [
        {
          kind: "dir",
          path: "~/.cursor",
          signal: "definitive",
          note: null,
        },
        {
          kind: "executable",
          name: "cursor-agent",
          signal: "definitive",
          note: "CLI on PATH.",
        },
      ],
    },
  },
  docs: [
    {
      label: "Cursor documentation",
      url: "https://docs.cursor.com",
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
          "Cursor 2.4 added Agent Skills (SKILL.md) across the editor and the cursor-agent CLI.",
        docs: [],
        sources: ["https://cursor.com/docs/skills.md"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".cursor/skills",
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
            path: ".claude/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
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
            path: ".codex/skills",
            shape: "directory",
            role: "additional",
            status: "compat",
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
        sources: [
          "https://cursor.com/docs/mcp.md",
          "https://prod.cursor.com/docs/mcp#using-mcpjson",
        ],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "universal",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: {
          variables: "env-colon",
          defaults: false,
        },
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".cursor/mcp.json",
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
            path: ".cursor/mcp.json",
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
            implicitTransport: "http-or-sse",
            typeField: {
              required: null,
              accepted: [null],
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
        notes:
          "Custom subagents are Markdown files with YAML frontmatter under .cursor/agents (project) or ~/.cursor/agents (user); added in Cursor 2.4.\n",
        docs: [],
        sources: ["https://cursor.com/docs/subagents.md"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".cursor/agents",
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
            path: ".cursor/agents",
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
          "Agent window hooks use a version 1 hooks.json file and flat entries. Grok CLI uses a different file layout and protocol.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".cursor/hooks.json",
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
            configRootRelativePath: "hooks.json",
          },
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".cursor/hooks.json",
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
          serializer: "flat-command-stdin",
          matcherKind: "regex",
          matcherSerialization: "bare",
          timeoutSerialization: "seconds",
          commandNameSerialization: "omit",
        },
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "cursor",
          sources: ["https://cursor.com/docs/hooks"],
          mechanism: ["command-stdin", "prompt"],
          conditions: ["Desktop agent window. Default failClosed setting."],
          limitations: [
            "Cloud agents skip early read-only turns and support fewer events. Grok CLI uses PascalCase and different failure defaults.",
          ],
          tools: { Shell: "shell", Read: "file.read", Write: "file.modify", Delete: "file.modify" },
          events: [
            beforeTool("preToolUse", {
              matcher: regex("Shell|Write"),
              effects: ["deny-call", "rewrite-input"],
              output:
                "permission deny or exit 2 blocks the call. updated_input rewrites arguments.",
              failure: {
                timeout: "proceed",
                abnormalTermination: "proceed",
                invalidOutput: "prevent",
                skipped: "proceed",
              },
              limitations: ["The schema accepts ask but the host does not enforce it."],
            }),
            afterTool("postToolUse", {
              matcher: regex("Shell|Write"),
              coverage: "partial",
              input: ["tool_name", "tool_input", "tool_output"],
              effects: ["add-context"],
              output:
                "additional_context appends feedback. updated_mcp_tool_output can replace MCP results.",
              limitations: [
                "Failure has a separate event. Output is serialized JSON and replacement is MCP-only.",
              ],
            }),
            nativeEvent("postToolUseFailure", "Following a failed or denied tool", {
              matcher: regex("Shell"),
              input: ["failure_type", "error_message", "is_interrupt"],
              effects: ["add-context"],
              output: "additional_context supplies extra feedback.",
            }),
            nativeEvent("subagentStart", "Before spawning a subagent", {
              matcher: regex("explore"),
              participants: "subagent",
              effects: ["deny-call"],
              output: "permission deny or ask blocks subagent creation.",
            }),
            nativeEvent("subagentStop", "When a subagent stops", {
              matcher: regex("explore"),
              participants: "subagent",
              effects: ["continue-as-prompt"],
              output: "followup_message continues a completed subagent within the loop limit.",
            }),
            nativeEvent("beforeSubmitPrompt", "Before prompt submission", {
              matcher: regex("UserPromptSubmit"),
              input: ["prompt", "attachments"],
              effects: ["deny-request"],
              output: "continue false blocks submission. user_message explains why.",
            }),
            nativeEvent("stop", "When the agent loop ends", {
              matcher: regex("Stop"),
              input: ["status", "loop_count"],
              effects: ["continue-as-prompt"],
              output: "followup_message submits a new user message, subject to the loop limit.",
            }),
            nativeEvent("sessionStart", "When a conversation is created", {
              effects: ["add-context", "change-environment"],
              output: "additional_context or env supplies initial settings.",
              limitations: ["Runs asynchronously. The host does not enforce continue false."],
            }),
            nativeEvent("sessionEnd", "Session ends"),
            nativeEvent("preCompact", "Before compaction"),
            nativeEvent("beforeShellExecution", "Before executing a shell command", {
              matcher: regex("^git ", "Matches command text."),
              input: ["command", "cwd"],
              effects: ["deny-call", "ask-approval"],
              output: "permission chooses deny or ask.",
              failure: {
                timeout: "proceed",
                abnormalTermination: "proceed",
                invalidOutput: "prevent",
              },
            }),
            nativeEvent("afterShellExecution", "After a shell command", {
              matcher: regex("^git "),
            }),
            nativeEvent("beforeMCPExecution", "Before an MCP call", {
              input: ["mcp_server_name", "tool_name"],
              effects: ["deny-call", "ask-approval"],
              output: "permission chooses deny or ask.",
              failure: {
                timeout: "proceed",
                abnormalTermination: "proceed",
                invalidOutput: "prevent",
              },
            }),
            nativeEvent("afterMCPExecution", "After an MCP call"),
            nativeEvent("beforeReadFile", "Before the agent reads a file", {
              matcher: regex("Read"),
              effects: ["deny-call"],
              output: "permission deny blocks reading.",
            }),
            nativeEvent("afterFileEdit", "After the agent edits a file", {
              matcher: regex("Write"),
            }),
            nativeEvent("beforeTabFileRead", "Before reading a file for inline completion", {
              matcher: regex("TabRead"),
            }),
            nativeEvent("afterTabFileEdit", "After editing a file for inline completion", {
              matcher: regex("TabWrite"),
            }),
            nativeEvent("afterAgentResponse", "After an agent response"),
            nativeEvent("afterAgentThought", "After an agent thought"),
          ],
        }),
      },
      axm: {
        status: "supported",
        writer: {
          locationIds: ["project", "user"],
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
      notes: null,
      docs: [],
      sources: ["https://cursor.com/docs/rules.md"],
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
          path: ".cursor/rules",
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
      availability: {
        via: "native",
      },
      vendorStatus: {
        state: "active",
      },
      notes: null,
      docs: [],
      sources: [
        "https://cursor.com/docs/cli/reference/permissions.md",
        "https://cursor.com/docs/cli/reference/parameters.md",
        "https://cursor.com/docs/agent/tools/terminal",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file", "ui-only", "cli-flag"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".cursor/permissions.json",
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
          id: "user-additional-1",
          scope: "user",
          root: "home",
          path: ".cursor/sandbox.json",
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
          gitignored: false,
        },
        {
          id: "project",
          scope: "project",
          root: "project",
          path: ".cursor/sandbox.json",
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
          id: "user-additional-2",
          scope: "user",
          root: "home",
          path: ".cursor/cli-config.json",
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
          gitignored: false,
        },
        {
          id: "project-additional-1",
          scope: "project",
          root: "project",
          path: ".cursor/cli.json",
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
          gitignored: false,
        },
      ],
      grammar: {
        style: "prefix",
        example: "axm",
        notes:
          "IDE: case-sensitive command prefix in terminalAllowlist. CLI: Tool-call syntax Shell()/Read()/Write() with glob patterns. Deny always beats allow.\n",
      },
      prerequisites: [
        {
          key: "Settings > Cursor Settings > Agents > Auto-Run",
          value: "Run in Sandbox | Run Everything",
          scope: "user",
          note: "IDE Auto-Run must be enabled before terminalAllowlist takes effect.",
        },
      ],
      cliFlags: [
        {
          flag: "--force",
          note: "Force allow commands unless explicitly denied.",
        },
        {
          flag: "--yolo",
          note: "Alias for --force.",
        },
      ],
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
              terminalAllowlist: ["${tool}"],
            },
            template: null,
          },
          cliShell: {
            destination: {
              kind: "location",
              locationId: "project-additional-1",
            },
            patch: {
              permissions: {
                allow: ["Shell(${tool})", "Shell(${tool}:*)"],
              },
            },
            template: null,
          },
          filesystem: {
            destination: {
              kind: "location",
              locationId: "project",
            },
            patch: {
              type: "workspace_readwrite",
              additionalReadwritePaths: [],
            },
            template: null,
          },
        },
      },
    },
  },
} as const satisfies Agent;
