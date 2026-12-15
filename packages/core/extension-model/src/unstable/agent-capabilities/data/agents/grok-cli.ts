import type { Agent } from "../../schema.js";

import {
  compatibilityDirectories,
  grokBuildReview,
  projectProjection,
  reader,
} from "../grok-build.js";

const settings = "https://docs.grok.com/build/settings";
const homeReference = "https://docs.grok.com/build/settings/reference";
const scopes = ["project", "user"] as const;
const nativeConfig = scopes.map((scope) => ({
  ...reader({
    scope,
    path: ".grok/config.toml",
    shape: "file",
    role: "primary",
    ...(scope === "user" ? { configRootRelativePath: "config.toml" } : {}),
  }),
  id: scope,
  format: "toml" as const,
}));

const cursorMcp = "Requires [compat.cursor] mcps enabled.";
const claudeMcp = "Requires [compat.claude] mcps enabled.";
const claudeRules = "Requires [compat.claude] rules enabled.";
const trusted = "Project content can be withheld until the repository is trusted.";

export const grokCliAgent = {
  id: "grok-cli",
  name: "Grok Build CLI",
  vendor: "SpaceXSI",
  homepage: "https://grok.com/product/build",
  interfaces: ["cli"],
  family: "grok-build",
  profile: {
    identity: {
      product: "Grok Build",
      surface: "CLI",
      edition: null,
      ownership: null,
      modelProviders: null,
    },
    review: {
      claimScope: "The standard and unified Grok CLI channels use the same installation target.",
      reviewedAt: "2026-12-15",
      sources: [
        "https://grok.com/news/cursor-is-now-grok-build",
        "https://docs.grok.com/build/whats-new",
        "https://x.ai/cli/install.sh",
        "https://x.ai/cli/unified/install.sh",
      ],
      conditions: [],
      limitations: [],
    },
    lifecycleQualifications: [],
  },
  rootDir: ".grok",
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
          kind: "executable",
          name: "grok",
          signal: "definitive",
          note: "Both Grok CLI release channels provide this command.",
        },
        {
          kind: "file",
          path: "~/.grok/config.toml",
          signal: "definitive",
          note: "A nonempty GROK_HOME selects the CLI user root. CLI 1.0.112 and 2.0.21 resolve relative values from the launch directory.",
        },
      ],
    },
  },
  docs: [
    {
      label: "Grok Build CLI",
      url: "https://docs.grok.com/build/whats-new",
    },
  ],
  capabilities: {
    skill: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Search walks up to the repository root. GROK_HOME selects the user root. Existing AXM links under ~/.grok/skills keep that destination. [skills] paths can add directories.",
        docs: [],
        ...grokBuildReview({
          sources: [
            "https://docs.grok.com/build/features/skills-plugins-marketplaces",
            homeReference,
          ],
          claimScope: "Local SKILL.md discovery and compatibility imports.",
          conditions: [trusted],
          limitations: [
            "Project .agents/skills and preference for a same-name .grok skill were observed with grok inspect on 1.0.112 and 2.0.21. The guide only promises the shared user directory.",
          ],
        }),
        scopes: ["user", "project"],
        standardsCompliance: "full",
        convention: "vendor",
        locations: [
          reader({ scope: "project", path: ".grok/skills", shape: "directory", role: "primary" }),
          reader({
            scope: "user",
            path: ".grok/skills",
            shape: "directory",
            role: "primary",
            configRootRelativePath: "skills",
          }),
          ...scopes.map((scope) => reader({ scope, path: ".agents/skills", shape: "directory" })),
          ...compatibilityDirectories(".cursor/skills", "Requires [compat.cursor] skills enabled."),
          ...compatibilityDirectories(".claude/skills", "Requires [compat.claude] skills enabled."),
        ],
      },
      axm: projectProjection,
    },
    "mcp-server": {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Project [mcp_servers] entries replace user entries by name. TOML outranks compatibility JSON. A disabled server can appear in grok mcp list and be absent from grok inspect.",
        docs: [],
        ...grokBuildReview({
          sources: ["https://docs.grok.com/build/features/mcp-servers", settings, homeReference],
          claimScope:
            "Local server declarations, braced variable expansion in TOML and name precedence.",
          conditions: [
            "Project TOML is read up to the Git root. Starting project servers requires trust.",
          ],
          limitations: [
            "Discovery does not verify connections, compatibility-file expansion or startup.",
          ],
        }),
        scopes: ["user", "project"],
        standardsCompliance: "partial",
        convention: "vendor",
        transports: ["stdio", "http", "sse"],
        mcpEnvExpansion: { variables: "braced", defaults: true },
        locations: [
          ...nativeConfig.map((file) => ({
            ...file,
            keyPath: ["mcp_servers"] as const,
            attribution: "agent" as const,
          })),
          ...scopes.map((scope) => ({
            ...reader({
              scope,
              path: ".cursor/mcp.json",
              shape: "file",
              status: "compat",
              condition: cursorMcp,
            }),
            id: `cursor-${scope}`,
            format: "json" as const,
            keyPath: ["mcpServers"] as const,
            attribution: "shared" as const,
          })),
          {
            ...reader({
              scope: "user",
              path: ".claude.json",
              shape: "file",
              status: "compat",
              condition: claudeMcp,
            }),
            id: "claude-user",
            format: "json",
            keyPath: ["mcpServers"],
            attribution: "shared",
          },
          {
            ...reader({
              scope: "project",
              path: ".mcp.json",
              shape: "file",
              status: "compat",
              condition:
                "Project servers require trust. This file can remain visible with Claude imports off.",
            }),
            id: "project-json",
            format: "json",
            keyPath: ["mcpServers"],
            attribution: "shared",
          },
        ],
        entryDialect: null,
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "AXM has no Grok Build CLI MCP configuration writer.",
      },
    },
    subagent: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Markdown definitions can shadow built-in types. Personas are separate TOML overlays. AXM keeps previously recorded ~/.grok/agents destinations when GROK_HOME is set.",
        docs: [],
        ...grokBuildReview({
          sources: [
            "https://docs.grok.com/build/features/subagents",
            "https://docs.grok.com/build/features/skills-plugins-marketplaces",
            homeReference,
          ],
          claimScope: "Local agent definitions and Claude compatibility.",
          conditions: ["Subagents are enabled by default."],
          limitations: [
            "With GROK_HOME, 1.0.112 and 2.0.21 listed agents from both the selected home and ~/.grok. Neither listed .cursor/agents. Invocation and same-name resolution remain unverified.",
          ],
        }),
        scopes: ["user", "project"],
        locations: [
          reader({ scope: "project", path: ".grok/agents", shape: "directory", role: "primary" }),
          reader({
            scope: "user",
            path: ".grok/agents",
            shape: "directory",
            role: "primary",
            configRootRelativePath: "agents",
          }),
          ...compatibilityDirectories(
            ".claude/agents",
            "Claude agent imports depend on the build. Inspection still listed definitions with [compat.claude] agents disabled.",
          ),
        ],
      },
      axm: projectProjection,
    },
    hook: {
      native: {
        availability: { via: "native" },
        vendorStatus: { state: "active" },
        notes:
          "Each hooks/*.json file groups events such as PreToolUse and PostToolUse by matcher. Timeouts use seconds and defaults vary by event. Crashes normally fail open unless failClosed is set.",
        docs: [],
        ...grokBuildReview({
          sources: [
            "https://docs.grok.com/build/features/hooks",
            "https://docs.grok.com/build/features/skills-plugins-marketplaces",
            homeReference,
          ],
          claimScope: "Hook file discovery, trust and documented compatibility.",
          conditions: [
            "Project hooks require trust. The user hooks-paths file can add search roots.",
          ],
          limitations: [
            "The file pattern is descriptive. AXM does not enumerate it. Cursor hooks were discovered with cursor_hook_entries enabled on 1.0.112 and 2.0.21. Execution remains unverified.",
          ],
        }),
        scopes: ["user", "project"],
        modeling: "native-unmodeled",
        locations: [
          ...scopes.map((scope) => ({
            ...reader({
              scope,
              path: ".grok/hooks/<name>.json",
              shape: "file",
              role: "primary",
              ...(scope === "user" ? { configRootRelativePath: "hooks/<name>.json" } : {}),
              ...(scope === "project" ? { condition: "Project hooks require trust." } : {}),
            }),
            id: scope,
            format: "json" as const,
            keyPath: ["hooks"],
          })),
          ...scopes.flatMap((scope) =>
            (["cursor", "claude"] as const).map((vendor) => ({
              ...reader({
                scope,
                path: vendor === "cursor" ? ".cursor/hooks.json" : ".claude/settings.json",
                shape: "file",
                status: "compat",
                condition:
                  vendor === "cursor"
                    ? "Requires [compat.cursor] hooks and [features] cursor_hook_entries. The latter defaults off on 1.0.112 and 2.0.21."
                    : "Requires [compat.claude] hooks enabled.",
              }),
              id: `${vendor}-${scope}`,
              format: "json" as const,
              keyPath: ["hooks"],
            })),
          ),
        ],
        entryDialect: null,
      },
      axm: {
        status: "unsupported",
        writer: null,
        reason: "AXM has no Grok Build CLI hook writer.",
      },
    },
  },
  instructions: {
    native: {
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes:
        "Global instructions precede repository rules. Deeper directories take priority. Git-ignored files are skipped. AXM shares the project AGENTS.md. The user file in GROK_HOME is a native reader only.",
      docs: [],
      ...grokBuildReview({
        sources: [
          "https://docs.grok.com/build/features/project-rules",
          "https://grok.com/product/build/changelog",
          homeReference,
        ],
        claimScope:
          "Instruction discovery, project filename variants, rule locations and precedence.",
        conditions: [trusted],
        limitations: [
          "The guide describes plain Markdown only. Cursor .mdc discovery is announced in 2.0.13 and observed on 1.0.112 and 2.0.21, absent on 1.0.70. Selector enforcement remains unverified.",
        ],
      }),
      scopes: ["user", "project"],
      standardsCompliance: "full",
      convention: "universal",
      kind: "agents-md",
      locations: [
        reader({ scope: "project", path: "AGENTS.md", shape: "file", role: "primary" }),
        reader({
          scope: "user",
          path: ".grok/AGENTS.md",
          shape: "file",
          configRootRelativePath: "AGENTS.md",
        }),
        reader({ scope: "project", path: ".grok/rules", shape: "directory" }),
        reader({
          scope: "user",
          path: ".grok/rules",
          shape: "directory",
          configRootRelativePath: "rules",
        }),
        ...["Agents.md", "AGENT.md"].map((path) =>
          reader({ scope: "project", path, shape: "file" }),
        ),
        ...["CLAUDE.md", "Claude.md", "CLAUDE.local.md"].map((path) =>
          reader({ scope: "project", path, shape: "file", status: "compat" }),
        ),
        ...compatibilityDirectories(".cursor/rules", "Requires [compat.cursor] rules enabled."),
        ...compatibilityDirectories(".claude/rules", claudeRules),
      ],
      nestedDiscovery: true,
      importSyntax: null,
    },
    axm: projectProjection,
  },
  permissions: {
    native: {
      availability: { via: "native" },
      vendorStatus: { state: "active" },
      notes:
        "Project and user [permission] rules are combined. Deny wins over allow. The default permission mode belongs in user or managed settings.",
      docs: [],
      ...grokBuildReview({
        sources: ["https://docs.grok.com/build/features/permissions", settings, homeReference],
        claimScope: "Local permission rules, invocation flags and configuration scopes.",
        conditions: [trusted],
        limitations: [
          "Inspection counts loaded rules. It does not establish effective grants or policy enforcement.",
        ],
      }),
      scopes: ["user", "project"],
      mechanism: ["config-file", "cli-flag"],
      locations: nativeConfig.map((file) => ({ ...file, keyPath: ["permission"] })),
      grammar: {
        style: "tool-call",
        example: "Bash(git *)",
        notes: "Rules can also use structured action, tool and pattern entries.",
      },
      prerequisites: [],
      cliFlags: [
        { flag: "--always-approve", note: "Skip permission prompts for tool calls." },
        {
          flag: "--permission-mode <mode>",
          note: "Select a session permission mode. Available modes depend on the build.",
        },
        { flag: "--allow <rule>", note: "Add a session allow rule." },
        { flag: "--deny <rule>", note: "Add a session deny rule." },
      ],
    },
    axm: {
      status: "unsupported",
      writer: null,
      reason: "AXM has no Grok Build CLI permission grant writer.",
    },
  },
} as const satisfies Agent;
