import {
  reviewedHooks,
  regex,
  nativeEvent,
  beforeTool,
  afterTool,
  sessionStart,
} from "../hook-events.js";
import type { Agent } from "../../schema.js";

export const geminiCliAgent = {
  id: "gemini-cli",
  name: "Gemini CLI",
  vendor: "Google",
  homepage: "https://github.com/google-gemini/gemini-cli",
  interfaces: ["cli"],
  family: "google",
  profile: {
    identity: {
      product: "Gemini CLI",
      surface: "CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: [
        "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/",
      ],
      conditions: [
        "Continued availability is for supported enterprise subscriptions or paid API-key usage.",
      ],
      limitations: [
        "Consumer retirement is edition-specific. Standard/Enterprise and paid API-key users continue to receive support.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [
      {
        scope: "edition",
        subject: "Consumer Gemini CLI",
        state: "retired",
        since: "2026-06-18",
        note: "Consumer access transitioned to Antigravity CLI; Standard, Enterprise and paid API access continue.",
        sources: [
          "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/",
        ],
      },
    ],
  },
  rootDir: ".gemini",
  lifecycle: {
    state: "active",
  },
  detection: {
    project: {
      // The .gemini root also holds Antigravity customization settings.
      markers: [
        { kind: "dir", path: ".gemini", signal: "ambiguous", note: "Shared Google directory." },
      ],
    },
    user: {
      markers: [
        {
          kind: "dir",
          path: "~/.gemini",
          signal: "ambiguous",
          note: "Shared Google directory.",
        },
        {
          kind: "executable",
          name: "gemini",
          signal: "definitive",
          note: "CLI on PATH.",
        },
      ],
    },
  },
  docs: [
    {
      label: "Gemini CLI documentation",
      url: "https://github.com/google-gemini/gemini-cli/tree/main/docs",
    },
    {
      label: "Transitioning Gemini CLI to Antigravity CLI",
      url: "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/",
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
        sources: ["https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/skills.md"],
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
          {
            scope: "user",
            root: "home",
            path: ".gemini/skills",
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
          "https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md",
        ],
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
            path: ".gemini/settings.json",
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
            path: ".gemini/settings.json",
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
              required: null,
              accepted: [null],
            },
            command: "split",
            envKey: "env",
          },
          remote: {
            typeField: {
              required: null,
              accepted: [null],
            },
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
          "Subagents are Markdown files with YAML frontmatter under .gemini/agents (project) or ~/.gemini/agents (user); shipped in Gemini CLI v0.38.1.\n",
        docs: [],
        sources: ["https://github.com/google-gemini/gemini-cli/blob/main/docs/core/subagents.md"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".gemini/agents",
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
            path: ".gemini/agents",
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
          "Gemini CLI runs synchronous commands. Its model, planning and response events have distinct boundaries.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".gemini/settings.json",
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
            path: ".gemini/settings.json",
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
          timeoutSerialization: "milliseconds",
          commandNameSerialization: "manifest",
        },
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "gemini-cli",
          sources: [
            "https://geminicli.com/docs/hooks/reference/",
            "https://github.com/google-gemini/gemini-cli/blob/153967b395520a79fb9c1839eaa47c0fb73764c0/packages/core/src/hooks/hookAggregator.ts",
            "https://github.com/google-gemini/gemini-cli/blob/153967b395520a79fb9c1839eaa47c0fb73764c0/packages/core/src/hooks/hookRunner.ts",
            "https://github.com/google-gemini/gemini-cli/blob/153967b395520a79fb9c1839eaa47c0fb73764c0/packages/core/src/hooks/types.ts",
          ],
          mechanism: ["command-stdin"],
          conditions: ["Commands receive native JSON on standard input."],
          limitations: [
            "Tool filters accept regular expressions. Lifecycle matchers compare exact values.",
          ],
          tools: {
            read_file: "file.read",
            read_many_files: "file.read",
            write_file: "file.modify",
            replace: "file.modify",
            run_shell_command: "shell",
            web_fetch: "web.fetch",
            google_web_search: "web.search",
          },
          events: [
            beforeTool("BeforeTool", {
              input: ["tool_name", "tool_input", "mcp_context", "original_request_name"],
              matcher: regex("run_shell_command|write_file"),
              effects: ["deny-call", "rewrite-input", "stop-agent"],
              output:
                "decision deny or exit 2 blocks a call. hookSpecificOutput.tool_input rewrites arguments. continue false ends the turn.",
              precedence: "A blocking decision wins. Argument changes merge in host order.",
              failure: { timeout: "proceed", abnormalTermination: "proceed" },
            }),
            afterTool("AfterTool", {
              input: [
                "tool_name",
                "tool_input",
                "tool_response",
                "mcp_context",
                "original_request_name",
              ],
              matcher: regex("run_shell_command"),
              effects: ["add-context", "replace-result", "stop-agent"],
              output:
                "hookSpecificOutput.additionalContext appends context. Denial hides the result and supplies feedback.",
              limitations: ["The original action already ran."],
            }),
            nativeEvent("BeforeAgent", "Before planning on submitted input", {
              input: ["prompt"],
              effects: ["add-context", "deny-request"],
              output:
                "additionalContext augments the prompt. Denial or exit 2 aborts the turn and erases the prompt.",
              limitations: ["Follow-up and retry prompts are not proven external submissions."],
            }),
            nativeEvent("AfterAgent", "After the final response", {
              frequency: "Once per completed turn",
              input: ["prompt", "prompt_response", "stop_hook_active"],
              effects: ["retry-response"],
              output: "Deny or exit 2 rejects the response and retries with feedback.",
            }),
            nativeEvent("BeforeModel", "Before sending a model request", {
              input: ["llm_request"],
              effects: ["stop-agent"],
              output: "Exit 2 skips the model call and ends the turn.",
            }),
            nativeEvent("AfterModel", "On model output", {
              frequency: "Per response chunk",
              input: ["llm_response"],
              effects: ["block-response"],
              output: "Exit 2 aborts the turn and discards model output.",
            }),
            nativeEvent("BeforeToolSelection", "Before the model selects tools", {
              input: ["llm_request"],
            }),
            sessionStart("Startup, resume or clear", {
              matcher: { kind: "literal-list", example: "startup", notes: "Exact start source." },
              effects: ["add-context"],
              output: "Return additionalContext or plain text. Flow control is ignored.",
            }),
            nativeEvent("SessionEnd", "When a session ends", {
              matcher: { kind: "literal-list", example: "exit", notes: "Exact reason." },
              limitations: ["Best effort. The CLI does not wait."],
            }),
            nativeEvent("Notification", "When permission is requested"),
            nativeEvent("PreCompress", "Before context compression"),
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
      notes:
        "Consumer access (free, AI Pro, AI Ultra) ended 2026-06-18; Antigravity CLI succeeded Gemini CLI for those tiers. Enterprise customers on paid API keys retain access. The contextFileName setting can also point Gemini CLI at AGENTS.md.\n",
      docs: [],
      sources: [
        "https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md",
        "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/",
      ],
      scopes: ["user", "project"],
      standardsCompliance: "parity",
      convention: "vendor",
      kind: "own-file",
      locations: [
        {
          scope: "project",
          root: "project",
          path: "GEMINI.md",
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
          path: ".gemini/GEMINI.md",
          shape: "file",
          role: "primary",
          status: "canonical",
          applicability: {
            kind: "always",
          },
          provenance: {
            kind: "sources",
            sources: ["https://geminicli.com/docs/cli/gemini-md/"],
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
        "https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md",
        "https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md",
        "https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md",
        "https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/trusted-folders.md",
      ],
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "user",
          scope: "user",
          root: "home",
          path: ".gemini/settings.json",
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
          path: ".gemini/settings.json",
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
        example: "run_shell_command(axm)",
        notes:
          "The current configuration reference exposes tools.allowed / tools.core / tools.exclude (formerly coreTools/excludeTools) and the policy engine; command-specific run_shell_command rules are simple string matches and should not be treated as a strong security boundary.\n",
      },
      prerequisites: [
        {
          key: "security.folderTrust.enabled",
          value: "true",
          scope: "user",
          note: "Untrusted folders disable all auto-acceptance regardless of other settings.",
        },
      ],
      cliFlags: [
        {
          flag: "--approval-mode=yolo",
          note: "Broad bypass; not tool-scoped. Blocked when security.disableYoloMode=true.",
        },
        {
          flag: "--yolo",
          note: "Alias for --approval-mode=yolo.",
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
              security: {
                folderTrust: {
                  enabled: true,
                },
                enablePermanentToolApproval: true,
              },
              tools: {
                allowed: ["run_shell_command(${tool})"],
              },
            },
            template: null,
          },
        },
      },
    },
  },
} as const satisfies Agent;
