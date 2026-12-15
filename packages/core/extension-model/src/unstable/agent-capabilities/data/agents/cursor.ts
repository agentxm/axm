import type { Agent } from "../../schema.js";

import {
  compatibilityDirectories,
  grokBuildReview,
  projectProjection,
  reader,
} from "../grok-build.js";

const desktopConfig = "https://docs.grok.com/build/agents-window/customize-cursor";
const desktopHooks = "https://docs.grok.com/build/agents-window/hooks";
const thirdParty = "Third-party imports must be enabled in Agents settings.";
const legacy = "Applies only to the legacy Cursor CLI.";

export const cursorAgent = {
  id: "cursor",
  name: "Grok Build Desktop",
  vendor: "SpaceXSI",
  homepage: "https://grok.com/product/build",
  interfaces: ["ide-extension", "cli"],
  family: "grok-build",
  profile: {
    identity: {
      product: "Grok Build",
      surface: "Desktop",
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
        "Grok Build Desktop was previously Cursor. Desktop 3.34.23 for Linux creates ~/.cursor before sign-in. The legacy Cursor CLI shares some Desktop paths.",
      reviewedAt: "2026-12-15",
      sources: [
        "https://grok.com/news/cursor-is-now-grok-build",
        "https://cursor.com/blog/joining-spacex",
        "https://docs.grok.com/build/agents-window/customize-cursor",
        "https://grok.com/product/download",
        "https://cursor.com/install",
        "https://x.ai/cli/unified/install.sh",
      ],
      conditions: [],
      limitations: [],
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
          name: "grok-build",
          signal: "definitive",
          note: "The Linux Desktop package provides this launcher, confirmed on 3.34.23.",
        },
        {
          kind: "executable",
          name: "cursor-agent",
          signal: "ambiguous",
          note: "The unified Grok CLI also installs this alias.",
        },
        {
          kind: "dir",
          path: "~/.local/share/cursor-agent/versions",
          signal: "supporting",
          note: "The legacy Cursor CLI installer places its releases here.",
        },
      ],
    },
  },
  docs: [
    {
      label: "Grok Build Desktop (formerly Cursor)",
      url: "https://docs.grok.com/build/agents-window/customize-cursor",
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
          "Desktop reads nested project skills. AXM keeps the existing shared user destination and the .cursor project destination.",
        docs: [],
        ...grokBuildReview({
          sources: [
            "https://docs.grok.com/build/agents-window/skills",
            desktopConfig,
            "https://grok.com/product/download",
          ],
          claimScope: "Local project, shared and user SKILL.md directories.",
          conditions: [],
          limitations: [
            "Priority for duplicate names in different Desktop skill directories is unverified.",
          ],
        }),
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          reader({ scope: "project", path: ".cursor/skills", shape: "directory", role: "primary" }),
          reader({ scope: "project", path: ".agents/skills", shape: "directory" }),
          reader({ scope: "user", path: ".agents/skills", shape: "directory", role: "primary" }),
          reader({ scope: "user", path: ".cursor/skills", shape: "directory" }),
          ...compatibilityDirectories(".claude/skills"),
          ...compatibilityDirectories(".codex/skills"),
          ...compatibilityDirectories(
            ".grok/skills",
            "Observed in Desktop 3.34.23 for Linux with default settings. Other builds and import settings are unverified.",
          ),
        ],
      },
      axm: projectProjection,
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
          "Project and user mcp.json files declare mcpServers. Desktop expands environment references with the env: prefix.",
        docs: [],
        ...grokBuildReview({
          sources: ["https://docs.grok.com/build/agents-window/mcp", desktopConfig],
          claimScope: "Local JSON configuration, transports and variable syntax.",
          conditions: [],
          limitations: ["Same-name server precedence and native connections remain unverified."],
        }),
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
          "Project definitions take precedence over user definitions. Within a scope, .cursor wins over .claude and .grok for the same name.",
        docs: [],
        ...grokBuildReview({
          sources: ["https://docs.grok.com/build/agents-window/subagents", desktopConfig],
          claimScope: "Markdown agent locations, precedence and third-party imports.",
          conditions: ["The legacy Cursor CLI reads project subagents only."],
          limitations: ["Tool and model equivalence across imported definitions is unverified."],
        }),
        scopes: ["user", "project"],
        locations: [
          reader({ scope: "project", path: ".cursor/agents", shape: "directory", role: "primary" }),
          reader({ scope: "user", path: ".cursor/agents", shape: "directory", role: "primary" }),
          ...compatibilityDirectories(".claude/agents"),
          ...compatibilityDirectories(".grok/agents", thirdParty),
        ],
      },
      axm: projectProjection,
    },
    hook: {
      native: {
        availability: {
          via: "native",
        },
        vendorStatus: {
          state: "active",
        },
        notes:
          "Version 1 hooks.json uses flat event arrays and timeouts in seconds. All matching hooks run. Project hooks take priority over user hooks, then Claude imports. Crashes normally fail open unless failClosed is set.",
        docs: [],
        ...grokBuildReview({
          sources: [
            desktopHooks,
            "https://docs.grok.com/build/agents-window/reference/third-party-hooks",
          ],
          claimScope: "Local command hooks, selected event decisions, scope and merge order.",
          conditions: ["Desktop project hooks require no separate hook trust step."],
          limitations: [
            "AXM projects command handlers only. Desktop accepts but does not enforce the preToolUse ask response. Native execution remains unverified.",
          ],
        }),
        scopes: ["user", "project"],
        mechanism: ["command-stdin"],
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
          ...(
            [
              ["project", ".claude/settings.local.json", "claude-local"],
              ["project", ".claude/settings.json", "claude-project"],
              ["user", ".claude/settings.json", "claude-user"],
            ] as const
          ).map(([scope, path, id]) => ({
            ...reader({ scope, path, shape: "file", status: "compat", condition: thirdParty }),
            id,
            format: "json" as const,
            keyPath: ["hooks"],
          })),
        ],
        events: [
          {
            nativeName: "preToolUse",
            canonical: "tool.pre",
            matcher: {
              kind: "regex",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
              {
                kind: "block",
                outcomes: ["allow", "deny"],
              },
              {
                kind: "modify",
                operations: ["modify-input"],
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "postToolUse",
            canonical: "tool.post",
            matcher: {
              kind: "regex",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
              {
                kind: "modify",
                operations: ["modify-output", "inject-context"],
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "beforeSubmitPrompt",
            canonical: "prompt.submit",
            matcher: {
              kind: "regex",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
              {
                kind: "block",
                outcomes: ["allow", "deny"],
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "sessionStart",
            canonical: "session.start",
            matcher: {
              kind: "none-imperative",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
              {
                kind: "block",
                outcomes: ["allow", "deny"],
              },
              {
                kind: "modify",
                operations: ["inject-context"],
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "stop",
            canonical: "turn.end",
            matcher: {
              kind: "regex",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "subagentStop",
            canonical: "subagent.stop",
            matcher: {
              kind: "regex",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "preCompact",
            canonical: "compaction.pre",
            matcher: {
              kind: "none-imperative",
              example: null,
              notes: null,
            },
            decision: [
              {
                kind: "observe",
              },
            ],
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
        ],
        tools: [
          {
            nativeName: "Shell",
            canonical: "shell.exec",
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "Read",
            canonical: "file.read",
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
          {
            nativeName: "Write",
            canonical: "file.write",
            sources: [desktopHooks],
            lastVerified: "2026-12-15",
          },
        ],
        entryDialect: {
          serializer: "flat-command-stdin",
          matcherKind: "regex",
          matcherSerialization: "bare",
          timeoutSerialization: "seconds",
          commandNameSerialization: "omit",
        },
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
      notes:
        "Team rules outrank project rules, then user settings. Desktop uses .mdc files in .cursor/rules. More specific AGENTS.md files override parent instructions.",
      docs: [],
      ...grokBuildReview({
        sources: ["https://docs.grok.com/build/agents-window/rules"],
        claimScope: "Project files, nested instructions, user settings and precedence.",
        conditions: [
          "Desktop user rules are configured in settings. AXM manages the shared project AGENTS.md.",
        ],
        limitations: ["Rule application during a session remains unverified."],
      }),
      scopes: ["project"],
      standardsCompliance: "full",
      convention: "universal",
      kind: "agents-md",
      locations: [
        reader({ scope: "project", path: "AGENTS.md", shape: "file", role: "primary" }),
        reader({ scope: "project", path: ".cursor/rules", shape: "directory" }),
      ],
      nestedDiscovery: true,
      importSyntax: null,
    },
    axm: projectProjection,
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
        "Team controls take precedence. Otherwise user and project permissions.json allowlists combine and replace the matching settings list. Project sandbox settings take priority over user settings.",
      docs: [],
      ...grokBuildReview({
        sources: [
          "https://docs.grok.com/build/agents-window/reference/permissions",
          "https://docs.grok.com/build/agents-window/reference/sandbox",
          "https://docs.grok.com/build/agents-window/agent/security/run-modes",
          "https://cursor.com/install",
        ],
        claimScope: "Desktop allowlists, sandbox locations and legacy Cursor CLI flags.",
        conditions: ["Legacy CLI configuration is separate from Grok Build CLI permission rules."],
        limitations: [
          "Historical CLI file grants are retained for compatibility. Their enforcement has not been reverified.",
        ],
      }),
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
          ...reader({
            scope: "project",
            path: ".cursor/permissions.json",
            shape: "file",
            role: "primary",
          }),
          id: "project-permissions",
          format: "json",
        },
        {
          id: "project",
          scope: "project",
          root: "project",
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
          ...reader({
            scope: "user",
            path: ".cursor-nightly/sandbox.json",
            shape: "file",
            condition: "Nightly uses this user sandbox instead of ~/.cursor/sandbox.json.",
          }),
          id: "nightly-sandbox",
          format: "json",
        },
        {
          ...reader({
            scope: "user",
            path: ".cursor/cli-config.json",
            shape: "file",
            condition: legacy,
          }),
          id: "user-additional-2",
          format: "json",
          gitignored: false,
        },
        {
          ...reader({
            scope: "project",
            path: ".cursor/cli.json",
            shape: "file",
            condition: legacy,
          }),
          id: "project-additional-1",
          format: "json",
          gitignored: false,
        },
      ],
      grammar: {
        style: "prefix",
        example: "axm",
        notes:
          "Desktop uses terminalAllowlist. Legacy Cursor CLI grants use Shell, Read and Write patterns.",
      },
      prerequisites: [
        {
          key: "Settings > Agents > Approvals & Execution",
          value: "Auto-review or Allowlist",
          scope: "user",
          note: "Team controls can override local allowlists.",
        },
      ],
      cliFlags: [
        {
          flag: "--force",
          note: "Legacy Cursor CLI only. Allow commands unless explicitly denied.",
        },
        {
          flag: "--yolo",
          note: "Legacy Cursor CLI alias for --force.",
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
