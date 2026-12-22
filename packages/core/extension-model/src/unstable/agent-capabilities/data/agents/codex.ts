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

export const codexAgent = {
  id: "codex",
  name: "Codex",
  vendor: "OpenAI",
  homepage: "https://learn.chatgpt.com/docs",
  interfaces: ["cli", "ide-extension"],
  family: "openai",
  profile: {
    identity: {
      product: "Codex",
      surface: "CLI and IDE extension",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: [
        "https://learn.chatgpt.com/docs/hooks",
        "https://developers.openai.com/codex/skills",
      ],
      conditions: [],
      limitations: [
        "Hook invocation and decisions reviewed; prompt/agent hook entries may parse without executing. Other existing paths retain their earlier evidence.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".codex",
  targeting: {
    extends: null,
    capabilities: {
      "structured-input": {
        grades: ["native"],
        nouns: {
          "tool:structured-input": "request_user_input",
        },
        affordances: {
          "do:ask-structured":
            "Use request_user_input to collect structured input, then STOP and wait for the response.",
        },
      },
    },
  },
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
          path: "~/.codex",
          signal: "definitive",
          note: null,
        },
        {
          kind: "executable",
          name: "codex",
          signal: "definitive",
          note: "CLI on PATH.",
        },
      ],
    },
  },
  docs: [
    {
      label: "Codex documentation",
      url: "https://learn.chatgpt.com/docs",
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
          "Reads SKILL.md skills from repository (.agents/skills) and user (~/.agents/skills) locations with progressive disclosure, using the cross-tool Agent Skills convention rather than a .codex/ path.\n",
        docs: [],
        sources: ["https://developers.openai.com/codex/skills"],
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
            scope: "user",
            root: "home",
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
        sources: ["https://developers.openai.com/codex/mcp/"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        transports: ["stdio", "http"],
        mcpEnvExpansion: {
          variables: "none",
          defaults: false,
        },
        locations: [
          {
            id: "project",
            scope: "project",
            root: "project",
            path: ".codex/config.toml",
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
            keyPath: ["mcp_servers"],
            attribution: "agent",
          },
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".codex/config.toml",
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
            keyPath: ["mcp_servers"],
            attribution: "agent",
            configRootRelativePath: "config.toml",
          },
        ],
        entryDialect: {
          activationField: {
            required: {
              name: "enabled",
              enabled: true,
              disabled: false,
            },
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
            envVarsKey: "env_vars",
            cwdKey: "cwd",
          },
          remote: {
            typeField: {
              required: null,
              accepted: [null],
            },
            urlKey: {
              "streamable-http": "url",
            },
            headersKey: "http_headers",
            bearerTokenEnvKey: "bearer_token_env_var",
            envHeadersKey: "env_http_headers",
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
          "Custom agents are standalone TOML files under .codex/agents (project) or ~/.codex/agents (user); a custom agent overrides a built-in of the same name.\n",
        docs: [],
        sources: ["https://learn.chatgpt.com/docs/agent-configuration/subagents"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".codex/agents",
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
            path: ".codex/agents",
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
          "Codex reads trusted command and MCP tool handlers. Parsed prompt and agent declarations do not execute.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".codex/hooks.json",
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
            path: ".codex/hooks.json",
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
            id: "user-toml",
            scope: "user",
            root: "home",
            path: ".codex/config.toml",
            shape: "file",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "toml",
            keyPath: ["hooks"],
            gitignored: false,
            configRootRelativePath: "config.toml",
          },
          {
            id: "project-toml",
            scope: "project",
            root: "project",
            path: ".codex/config.toml",
            shape: "file",
            role: "additional",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "toml",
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
          protocol: "codex",
          sources: [
            "https://learn.chatgpt.com/docs/hooks",
            "https://github.com/openai/codex/blob/b3155d33aebca26713c214d2211174b0dfddd357/codex-rs/hooks/src/events/common.rs",
            "https://github.com/openai/codex/blob/b3155d33aebca26713c214d2211174b0dfddd357/codex-rs/hooks/src/events/permission_request.rs",
            "https://github.com/openai/codex/blob/b3155d33aebca26713c214d2211174b0dfddd357/codex-rs/hooks/src/events/pre_tool_use.rs",
            "https://github.com/openai/codex/blob/b3155d33aebca26713c214d2211174b0dfddd357/codex-rs/hooks/src/events/stop.rs",
          ],
          mechanism: ["command-stdin", "mcp"],
          conditions: [
            "Synchronous command hooks with the default failure policy. Codex requires review of the exact non-managed definition and trusts only approved project layers.",
          ],
          limitations: [
            "MCP tool hooks are a separate host capability. Oversized output can be truncated and saved on disk.",
          ],
          tools: { apply_patch: "file.modify", Bash: "shell" },
          events: [
            beforeTool("PreToolUse", {
              matcher: regex(
                "Bash|apply_patch",
                "Edit and Write match apply_patch. The payload retains apply_patch.",
              ),
              coverage: "partial",
              participants: "both",
              input: ["tool_name", "tool_use_id", "tool_input", "turn_id"],
              effects: ["deny-call", "rewrite-input", "add-context"],
              output:
                "Exit 2 or permissionDecision deny prevents dispatch. updatedInput requires allow and grants no permission.",
              precedence: "Any denial wins. Otherwise the last completed valid rewrite wins.",
              failure: {
                timeout: "proceed",
                invalidOutput: "proceed",
                abnormalTermination: "proceed",
                skipped: "proceed",
              },
              limitations: [
                "Most local tools, including nested code mode calls. Specialized routes and write_stdin polling can bypass delivery.",
              ],
            }),
            permissionRequest({
              matcher: regex("Bash|apply_patch"),
              effects: ["grant-approval", "deny-approval"],
              output: "hookSpecificOutput.decision.behavior chooses allow or deny.",
              precedence: "Any denial wins over approval. No decision leaves approval to the host.",
            }),
            afterTool("PostToolUse", {
              matcher: regex("Bash|apply_patch"),
              coverage: "partial",
              participants: "both",
              input: ["turn_id", "tool_name", "tool_input", "tool_use_id", "tool_response"],
              effects: ["add-context", "replace-result"],
              output:
                "additionalContext appends developer context. A blocking decision replaces the result with feedback without undoing the call.",
              limitations: [
                "Includes nonzero Bash exits. A nested call in code mode may reject its promise. updatedMCPToolOutput is unsupported.",
              ],
            }),
            promptSubmit({
              effects: ["deny-request", "add-context"],
              output:
                "decision block or exit 2 prevents submission. additionalContext supplies developer context.",
              limitations: ["Prompt denial does not establish the disposition of all attachments."],
            }),
            sessionStart("Startup, resume, clear, compact or fork", {
              matcher: regex("startup"),
              effects: ["add-context"],
              output: "Return plain stdout or hookSpecificOutput.additionalContext.",
            }),
            nativeEvent("SessionEnd", "When the main thread ends", {
              participants: "root",
              matcher: regex("other"),
              maxTimeoutMs: 3000,
            }),
            stop({
              participants: "root",
              canonical: "Stop",
              effects: ["continue-as-prompt", "stop-agent"],
              output: "decision block creates a continuation prompt from the hook reason.",
              limitations: [
                "A hook prompt acts as input to the next turn. No separate UserPromptSubmit delivery or portable continuation semantics are established.",
              ],
              precedence: "continue false overrides requests to continue.",
            }),
            nativeEvent("SubagentStart", "Subagent starts", {
              participants: "subagent",
              matcher: regex("explorer"),
              effects: ["add-context"],
              output: "additionalContext reaches the new subagent.",
            }),
            nativeEvent("SubagentStop", "Subagent finishes", {
              participants: "subagent",
              matcher: regex("explorer"),
              effects: ["request-continuation"],
              output: "decision block or exit 2 requests another subagent attempt.",
              precedence: "continue false overrides continuation.",
            }),
            nativeEvent("Interrupt", "A turn is interrupted", { maxTimeoutMs: 3000 }),
            nativeEvent("PreCompact", "Before compaction", {
              matcher: regex("manual|auto"),
              input: ["trigger"],
            }),
            nativeEvent("PostCompact", "After compaction", {
              matcher: regex("manual|auto"),
              input: ["trigger"],
            }),
            nativeEvent("PreModelRequest", "Immediately before sending a model request", {
              frequency: "Per attempt including retries",
              input: ["model", "turn_id"],
            }),
            nativeEvent("PostModelRequest", "After a model response or error", {
              frequency: "Per attempt including retries",
              input: ["model", "turn_id"],
            }),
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
      availability: {
        via: "native",
      },
      vendorStatus: {
        state: "active",
      },
      notes: null,
      docs: [],
      sources: ["https://github.com/openai/codex/blob/main/docs/agents_md.md"],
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
        {
          scope: "user",
          root: "home",
          path: ".codex/AGENTS.md",
          configRootRelativePath: "AGENTS.md",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "sources",
            sources: ["https://learn.chatgpt.com/docs/agent-configuration/agents-md"],
          },
        },
        {
          scope: "user",
          root: "home",
          path: ".codex/AGENTS.override.md",
          configRootRelativePath: "AGENTS.override.md",
          shape: "file",
          role: "additional",
          status: "canonical",
          applicability: {
            kind: "conditional",
            condition: "Overrides AGENTS.md when non-empty under the selected CODEX_HOME.",
          },
          provenance: {
            kind: "sources",
            sources: ["https://learn.chatgpt.com/docs/agent-configuration/agents-md"],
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
        "https://learn.chatgpt.com/docs/config-file/config-reference",
        "https://learn.chatgpt.com/docs/permissions",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".codex/config.toml",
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
          configRootRelativePath: "config.toml",
        },
        {
          id: "user-additional-1",
          scope: "user",
          root: "home",
          path: ".codex/axm.config.toml",
          shape: "file",
          role: "additional",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "capability-sources",
          },
          format: "toml",
          gitignored: false,
          configRootRelativePath: "axm.config.toml",
        },
      ],
      grammar: {
        style: "glob",
        example: '[permissions.agentxm.filesystem.":workspace_roots"] "." = "write"',
        notes:
          "Permission profiles combine filesystem, network, and workspace-root rules. Narrower deny rules remain in force over broader readable or writable paths.\n",
      },
      prerequisites: [
        {
          key: "default_permissions",
          value: "agentxm",
          scope: "user",
          note: "Selects the named permission profile.",
        },
      ],
      cliFlags: [
        {
          flag: "--yolo",
          note: "Alias for danger-full-access; use only when broad local access is intentional.",
        },
        {
          flag: "--dangerously-bypass-approvals-and-sandbox",
          note: "Runs without local sandbox restrictions.",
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
              locationId: "user-additional-1",
            },
            patch: {
              default_permissions: "agentxm",
              permissions: {
                agentxm: {
                  extends: ":workspace",
                },
              },
            },
            template: null,
          },
          filesystem: {
            destination: {
              kind: "location",
              locationId: "user-additional-1",
            },
            patch: {
              default_permissions: "agentxm",
              permissions: {
                agentxm: {
                  extends: ":workspace",
                  workspace_roots: {
                    "${workspaceRoot}": true,
                  },
                  filesystem: {
                    ":workspace_roots": {
                      ".": "write",
                    },
                  },
                  network: {
                    enabled: true,
                  },
                },
              },
            },
            template: null,
          },
        },
      },
    },
  },
} as const satisfies Agent;
