import { reviewedHooks } from "../hook-events.js";
import { devinHookLocations, devinHookFacts } from "../devin-hooks.js";
import type { Agent } from "../../schema.js";

export const devinAgent = {
  id: "devin",
  name: "Devin CLI",
  vendor: "Cognition",
  homepage: "https://devin.ai",
  interfaces: ["cli"],
  family: null,
  profile: {
    identity: {
      product: "Devin",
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
        "https://docs.devin.ai/cli/subagents",
        "https://docs.devin.ai/cli/extensibility/mcp/configuration",
      ],
      conditions: [],
      limitations: [
        "Flat and directory subagent forms reviewed; MCP uses current CLI documentation rather than older desktop configuration descriptions.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".devin",
  lifecycle: {
    state: "active",
  },
  detection: {
    project: {
      markers: [
        {
          kind: "dir",
          path: ".devin",
          signal: "definitive",
          note: null,
        },
      ],
    },
    user: {
      markers: [
        {
          kind: "dir",
          path: "$XDG_CONFIG_HOME/devin",
          signal: "definitive",
          note: null,
        },
      ],
    },
  },
  docs: [
    {
      label: "Devin CLI documentation",
      url: "https://docs.devin.ai/cli",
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
          "Devin also reads universal .agents/skills locations; AXM targets the native .devin/skills project path and XDG user path.\n",
        docs: [],
        sources: ["https://docs.devin.ai/cli/extensibility/skills/overview"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".devin/skills",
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
          "Devin CLI stores MCP servers under mcpServers in layered config files. Remote URL servers default to Streamable HTTP and can fall back to SSE.",
        docs: [],
        sources: ["https://docs.devin.ai/cli/extensibility/mcp/configuration"],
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
            id: "project",
            scope: "project",
            root: "project",
            path: ".devin/mcp_config.json",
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
            path: ".config/devin/mcp_config.json",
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
            required: {
              name: "disabled",
              enabled: false,
              disabled: true,
            },
            accepted: [
              {
                name: "disabled",
                enabled: false,
                disabled: true,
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
          "Custom Devin CLI subagents are AGENT.md files under .devin/agents, .agents/agents, or the global Devin agents directory. Claude Code .claude/agents/*.md files are also imported.",
        docs: [],
        sources: ["https://docs.devin.ai/cli/subagents"],
        scopes: ["user", "project"],
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".devin/agents",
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
          "Devin CLI reads the standalone event map and nested configuration. Tool names vary with mode, model and available tools.",
        locations: devinHookLocations,
        entryDialect: {
          serializer: "command-stdin",
          matcherKind: "regex",
          matcherSerialization: "bare",
          timeoutSerialization: "seconds",
          commandNameSerialization: "omit",
        },
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "devin",
          sources: [
            "https://docs.devin.ai/cli/extensibility/hooks/overview",
            "https://docs.devin.ai/cli/extensibility/hooks/lifecycle-hooks",
          ],
          mechanism: ["command-stdin", "prompt"],
          conditions: ["Local CLI command hooks."],
          limitations: [
            "SessionTitle and SessionEnd are unavailable in cloud sessions. Optional Claude settings readers may contribute additional hooks.",
          ],
          ...devinHookFacts,
        }),
      },
      axm: {
        status: "supported",
        writer: {
          locationIds: ["project-additional-1"],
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
      sources: ["https://docs.devin.ai/cli/extensibility/rules"],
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
      notes:
        "Devin CLI permissions use allow/ask/deny arrays in layered config files. Rules cover scope matchers such as Read/Write/Exec/Fetch and tool names such as read/edit/grep/glob/exec.",
      docs: [],
      sources: ["https://docs.devin.ai/cli/reference/permissions"],
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: [
        {
          id: "project",
          scope: "project",
          root: "project",
          path: ".devin/config.json",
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
          path: ".devin/config.local.json",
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
          path: ".config/devin/config.json",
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
        example: "Exec(axm)",
        notes:
          "Exec rules match shell command prefixes as complete words; Read/Write rules use glob-style path scopes.",
      },
      prerequisites: [],
      cliFlags: [
        {
          flag: "--permission-mode",
          note: "Selects modes such as normal, accept edits, bypass, or autonomous with sandboxing.",
        },
        {
          flag: "--sandbox",
          note: "Enables OS-level sandboxing and autonomous permission behavior.",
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
              locationId: "project",
            },
            patch: {
              permissions: {
                allow: ["Exec(${tool})"],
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
              permissions: {
                allow: ["Read(**)", "Write(**)", "edit"],
              },
            },
            template: null,
          },
        },
      },
    },
  },
} as const satisfies Agent;
