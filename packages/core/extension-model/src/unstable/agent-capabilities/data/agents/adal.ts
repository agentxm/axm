import type { Agent } from "../../schema.js";
export const adalAgent = {
  id: "adal",
  name: "AdaL",
  vendor: "SylphAI",
  homepage: "https://adalagent.ai",
  interfaces: ["cli", "ide-extension"],
  family: null,
  rootDir: ".adal",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "AdaL documentation",
      url: "https://docs.sylph.ai",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes: null,
        docs: [],
        sources: ["https://docs.sylph.ai/features/plugins-and-skills"],
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "project",
            root: "project",
            path: ".adal/skills",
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
    "mcp-server": {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "AdaL manages MCP servers through the /mcp CLI flow and stores OAuth tokens under ~/.adal/mcp-auth; the docs describe add/remove/test actions rather than a stable editable config file.",
        docs: [],
        sources: [
          "https://docs.sylph.ai/features/mcp-support-proposed",
          "https://docs.sylph.ai/features/mcp-support-proposed/",
        ],
        scopes: ["user"],
        standardsCompliance: "partial",
        convention: "vendor",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: {
          variables: "braced",
          defaults: false,
        },

        locations: [],

        entryDialect: null,

        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://docs.sylph.ai/features/mcp-support-proposed/"],
          conditions: ["Applies to the documented AdaL coding CLI."],
          limitations: [
            "Reviewed the indexed vendor guide. Its URL now redirects to video product documentation, so current distribution is unconfirmed.",
            "No vendor runtime or AXM writer execution was performed.",
            "Existing file dialect and environment expansion were not revalidated.",
          ],
          claimScope: "AdaL CLI add flow for local stdio and remote HTTP or legacy SSE servers.",
        },
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "AXM has not implemented an AdaL MCP writer for the CLI-managed MCP store.",
      },
    },
    subagent: {
      native: {
        availability: { via: "unknown" },
        vendorStatus: { state: "active" },
        notes:
          "Native availability is not established by this review; absence of a modeled AXM installation target does not establish vendor absence.",
        docs: [],
        sources: [],
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
    hook: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "AdaL supports command-only PreToolUse, PostToolUse, PostToolUseFailure, UserPromptSubmit, PermissionRequest and Stop hooks in user settings. Project and plugin hook scopes are not supported.",
        docs: [],
        sources: ["https://docs.sylph.ai/customize/lifecycle-hooks/"],

        scopes: ["user"],
        modeling: "native-unmodeled",
        entryDialect: null,
        locations: [
          {
            scope: "user",
            root: "home",
            path: ".adal/settings.json",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            id: "user",
            format: "json",
            keyPath: ["hooks"],
            attribution: "agent",
          },
        ],
        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://docs.sylph.ai/customize/lifecycle-hooks/"],
          conditions: ["Applies to the documented AdaL coding CLI."],
          limitations: [
            "Reviewed the indexed vendor guide. Its URL now redirects to video product documentation, so current distribution is unconfirmed.",
            "No vendor runtime or AXM writer execution was performed.",
            "Event serialization and AXM writing remain unmodeled.",
          ],
          claimScope:
            "User settings support command hooks for prompts, permission requests, tool operations and turn completion.",
        },
      },
      axm: {
        status: "unsupported",
        writer: null,
      },
    },
  },
  instructions: {
    native: {
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes: null,
      docs: [],
      sources: ["https://docs.sylph.ai/getting-started/workflows-and-examples"],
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
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes:
        "AdaL exposes /permissions to configure approval behavior, but the public docs do not document a stable settings file shape for AXM to patch.",
      docs: [],
      sources: ["https://docs.sylph.ai/features/slash-commands"],
      scopes: ["user"],
      mechanism: ["ui-only"],
      locations: [],
      grammar: null,
      prerequisites: [],
      cliFlags: [],
    },
    axm: {
      status: "unsupported",
      writer: null,
      reason:
        "AXM has not implemented an AdaL permission writer for the interactive /permissions surface.",
    },
  },

  profile: {
    identity: {
      product: "AdaL",
      surface: "AdaL CLI and editor integration",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: [
        "https://docs.sylph.ai/customize/lifecycle-hooks/",
        "https://docs.sylph.ai/features/mcp-support-proposed/",
      ],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: skill, subagent, instructions, permissions.",
      ],
      claimScope: "User-scoped command lifecycle hooks",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
