import { reviewedHooks } from "../hook-events.js";
import { devinHookLocations, devinHookFacts } from "../devin-hooks.js";
import type { Agent } from "../../schema.js";

export const windsurfAgent = {
  id: "windsurf",
  name: "Devin Desktop (Windsurf)",
  vendor: "Cognition",
  homepage: "https://devin.ai/desktop",
  interfaces: ["ide-extension"],
  family: "cognition",
  profile: {
    identity: {
      product: "Devin Desktop",
      surface: "Desktop",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope:
        "Product identity and the specific capability or lifecycle changes described in this review; other capability evidence is retained separately.",
      reviewedAt: "2026-10-01",
      sources: [
        "https://docs.devin.ai/desktop/changelog",
        "https://docs.devin.ai/desktop/devin-local",
      ],
      conditions: [],
      limitations: [
        "Cascade removal and Devin Local reviewed. Stable catalog ID is retained; legacy Cascade capability paths are not automatically Devin Local paths.",
        "This review does not renew historical AXM runtime verification.",
      ],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".windsurf",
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
      label: "Devin Desktop documentation",
      url: "https://docs.devin.ai/desktop",
    },
    {
      label: "Windsurf is now Devin Desktop",
      url: "https://devin.ai/blog/windsurf-is-now-devin-desktop",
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
          "Devin Desktop reads SKILL.md skills from .windsurf/skills (project) and ~/.codeium/windsurf/skills (user) with progressive disclosure. It also discovers universal .agents/skills paths. The built-in Cascade agent reached end-of-life 2026-07-01 and is being replaced by Devin Local; the .windsurf/* and ~/.codeium/windsurf/* config surfaces persist under Devin Local.\n",
        docs: [],
        sources: ["https://docs.devin.ai/desktop/cascade/skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".windsurf/skills",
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
            path: ".codeium/windsurf/skills",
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
        sources: ["https://docs.devin.ai/desktop/cascade/mcp"],
        scopes: ["user"],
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
            path: ".codeium/windsurf/mcp_config.json",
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
              "streamable-http": "serverUrl",
            },
            headersKey: "headers",
          },
        },
      },
      axm: {
        status: "supported",
        writer: {
          config: {
            locationIds: ["user"],
          },
        },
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
        notes:
          "The reviewed desktop instruction documentation does not establish a reusable custom-subagent target. This is not evidence that the current product lacks subagents.",
        docs: [],
        sources: ["https://docs.devin.ai/desktop/cascade/agents-md"],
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
          "Devin Local in Devin Desktop uses the Devin lifecycle protocol. The previous Cascade file layout does not establish registration support for this host.",
        locations: devinHookLocations,
        entryDialect: null,
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "devin",
          sources: [
            "https://docs.devin.ai/desktop/devin-local/customizations",
            "https://docs.devin.ai/desktop/cascade/hooks",
            "https://docs.devin.ai/cli/extensibility/hooks/overview",
            "https://docs.devin.ai/cli/extensibility/hooks/lifecycle-hooks",
          ],
          mechanism: ["command-stdin", "prompt"],
          conditions: ["Devin Local in a trusted workspace."],
          limitations: [
            "Restricted Mode neither loads nor runs hooks. Legacy Cascade readers do not describe the current protocol.",
          ],
          ...devinHookFacts,
        }),
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "AXM does not write hooks for Devin Desktop.",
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
      sources: ["https://docs.devin.ai/desktop/cascade/agents-md"],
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
          path: ".devin/rules",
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
      sources: ["https://docs.devin.ai/desktop/terminal", "https://docs.devin.ai/desktop/cascade"],
      scopes: ["user"],
      mechanism: ["config-file", "ui-only"],
      locations: [],
      grammar: {
        style: "prefix",
        example: "axm",
        notes:
          "windsurf.cascadeCommandsAllowList is prefix-matched. Workspace-scoped override for these keys is not documented; configure at user scope. Teams/Enterprise can merge in lists via the Admin Portal.\n",
      },
      prerequisites: [
        {
          key: "Cascade auto-execution level",
          value: "allowlist_only | turbo",
          scope: "user",
          note: "Disabled and Auto modes ignore allowlist entries; set via the Windsurf Settings panel.",
        },
      ],
      cliFlags: [],
    },
    axm: {
      status: "supported",
      writer: {
        grants: {
          shell: {
            destination: {
              kind: "settings-ui",
            },
            patch: {
              "windsurf.cascadeCommandsAllowList": ["${tool}"],
            },
            template: null,
          },
        },
      },
    },
  },
} as const satisfies Agent;
