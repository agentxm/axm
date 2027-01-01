import { reviewedHooks, nativeEvent, beforeTool, afterTool } from "../hook-events.js";
import type { Agent } from "../../schema.js";
export const hermesAgent = {
  id: "hermes",
  name: "Hermes Agent",
  vendor: "Nous Research",
  homepage: "https://hermes-agent.nousresearch.com",
  interfaces: ["cli"],
  family: null,
  rootDir: ".hermes",
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: { markers: [] },
  },
  docs: [
    {
      label: "Hermes Agent documentation",
      url: "https://hermes-agent.nousresearch.com/docs",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Hermes reads SKILL.md skills from ~/.hermes/skills as the source of truth. Additional external skill directories can be configured in ~/.hermes/config.yaml for shared team use.\n",
        docs: [],
        sources: ["https://hermes-agent.nousresearch.com/docs/user-guide/features/skills"],
        scopes: ["user"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          {
            scope: "user",
            root: "home",
            path: ".hermes/skills",
            shape: "directory",
            role: "primary",
            status: "canonical",
            applicability: { kind: "always" },
            provenance: { kind: "capability-sources" },
          },
        ],

        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://hermes-agent.nousresearch.com/docs/user-guide/features/skills"],
          conditions: [],
          limitations: [
            "No vendor runtime or AXM writer execution was performed.",
            "Additional directory precedence and every frontmatter field were not revalidated.",
          ],
          claimScope:
            "Hermes uses ~/.hermes/skills as its primary library and can scan additional directories configured in skills.external_dirs.",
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
        notes:
          "Hermes declares MCP servers under mcp_servers in ~/.hermes/config.yaml. AXM writes declared named entries in that YAML file without ownership metadata, preserving other entries and coexisting with hermes mcp commands.\n",
        docs: [],
        sources: ["https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp"],
        scopes: ["user"],
        standardsCompliance: "partial",
        convention: "vendor",
        transports: ["stdio", "http"],

        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".hermes/config.yaml",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "yaml",
            keyPath: ["mcp_servers"],
            attribution: "agent",
          },
        ],

        entryDialect: {
          activationField: {
            required: { name: "enabled", enabled: true, disabled: false },
            accepted: [{ name: "enabled", enabled: true, disabled: false }],
          },
          stdio: {
            typeField: { required: null, accepted: [null] },
            command: "split",
            envKey: "env",
          },
          remote: {
            typeField: { required: null, accepted: [null] },
            urlKey: { "streamable-http": "url" },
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
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Native delegate_task workers have isolated contexts, parallel execution and configurable delegation models.",
        docs: [],
        sources: ["https://hermes-agent.nousresearch.com/docs/user-guide/features/delegation/"],

        scopes: [],
        locations: [],
        review: {
          reviewedAt: "2027-01-01",
          sources: ["https://hermes-agent.nousresearch.com/docs/user-guide/features/delegation/"],
          conditions: [],
          limitations: [
            "No vendor runtime or AXM writer execution was performed.",
            "No automatically discoverable custom-subagent directory or configuration scope was established.",
          ],
          claimScope:
            "Hermes delegate_task launches children with isolated contexts and terminal sessions, supports parallel batches and respects delegation.model.",
        },

        modeling: "native-unmodeled",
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
        docs: [],
        scopes: ["user"],
        notes:
          "Shell hooks read JSON on standard input after profile consent. Python plugins, outbound webhooks and Gateway hooks have separate execution contracts.",
        locations: [
          {
            id: "user",
            scope: "user",
            root: "home",
            path: ".hermes/config.yaml",
            shape: "file",
            role: "primary",
            status: "canonical",
            applicability: {
              kind: "always",
            },
            provenance: {
              kind: "capability-sources",
            },
            format: "yaml",
            gitignored: false,
          },
          {
            id: "user-additional-1",
            scope: "user",
            root: "home",
            path: ".hermes/shell-hooks-allowlist.json",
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
        entryDialect: null,
        ...reviewedHooks({
          reviewedAt: "2026-12-21",
          protocol: "hermes",
          sources: [
            "https://hermes-agent.nousresearch.com/docs/user-guide/features/hooks/",
            "https://github.com/NousResearch/hermes-agent/blob/8d1d4914d528f3bc6a1d1c4411755fa60ce5288d/agent/shell_hooks/registry.py",
            "https://github.com/NousResearch/hermes-agent/blob/8d1d4914d528f3bc6a1d1c4411755fa60ce5288d/agent/shell_hooks/runner.py",
          ],
          mechanism: ["command-stdin", "raw", "http"],
          conditions: [
            "Shell hooks in the active profile. Each event and command pair requires consent.",
          ],
          limitations: ["Gateway directories do not establish CLI event support."],
          tools: { terminal: "shell" },
          events: [
            beforeTool("pre_tool_call", {
              effects: ["deny-call"],
              output: "action block or exit 2 interrupts the tool call.",
              failure: {
                timeout: "proceed",
                launchError: "proceed",
                invalidOutput: "proceed",
                skipped: "proceed",
              },
              limitations: [
                "An unapproved command can be skipped. fail_closed changes errors on blocking events.",
              ],
            }),
            afterTool("post_tool_call", { input: ["tool_name", "tool_input"] }),
            nativeEvent("pre_llm_call", "Before a model call", {
              frequency: "Per model request",
              effects: ["add-context"],
              output: "Supply context to the model before the request.",
            }),
            nativeEvent("post_llm_call", "After a model response", {
              frequency: "Per model response",
            }),
            nativeEvent("on_session_start", "When a profile session begins"),
            nativeEvent("subagent_stop", "When a subagent stops", { participants: "subagent" }),
            nativeEvent("transform_llm_output", "Before delivering model output"),
          ],
        }),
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
      notes:
        "Hermes reads AGENTS.md as a recursive project instruction source. .hermes.md and SOUL.md are higher-priority native alternatives at the git root, but AGENTS.md is the cross-tool standard AXM writes.\n",
      docs: [],
      sources: ["https://hermes-agent.nousresearch.com/docs/user-guide/configuration"],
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

  profile: {
    identity: {
      product: "Hermes Agent",
      surface: "Hermes CLI and Gateway; hook behavior varies by surface",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      reviewedAt: "2026-10-01",
      sources: [
        "https://hermes-agent.nousresearch.com/docs/user-guide/features/hooks/",
        "https://hermes-agent.nousresearch.com/docs/user-guide/features/delegation/",
        "https://hermes-agent.nousresearch.com/docs/user-guide/features/skills",
      ],
      conditions: [],
      limitations: [
        "Documentation and public source review only; no vendor runtime execution or AXM configuration verification.",
        "Capability mechanics not revalidated in this review: mcp-server, instructions, permissions.",
      ],
      claimScope: "Hook systems and native subagent delegation",
    },
    lifecycleQualifications: [],
  },
} as const satisfies Agent;
