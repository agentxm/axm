/** The App and CLI share customization files, independently of how each is detected. */
import type { Agent, NativeReadLocation } from "../schema.js";

const discovery = "https://antigravity.google/docs/customization-discovery/";
const skills = "https://antigravity.google/docs/skills/";
const rules = "https://antigravity.google/docs/rules/";
const mcp = "https://antigravity.google/docs/mcp/";
const hooks = "https://antigravity.google/docs/hooks/";
const agents = "https://antigravity.google/docs/subagents/";
const permissions = "https://antigravity.google/docs/permissions/";

const native = {
  availability: { via: "native" },
  vendorStatus: { state: "active" },
  scopes: ["user", "project"],
  docs: [],
} as const;

const convention = {
  standardsCompliance: "full",
  convention: "universal",
} as const;

const review = (
  claimScope: string,
  sources: readonly [string, ...string[]],
  limitations: readonly string[] = [],
  conditions: readonly string[] = [],
) => ({
  reviewedAt: "2026-12-15",
  claimScope,
  sources,
  conditions,
  limitations,
});

const verified = (requirement: string, limitation: string) =>
  ({
    verifiedAt: "2026-12-15",
    boundary: "configuration",
    evidence: [`specification:${requirement}`],
    limitations: [limitation],
  }) as const;

export const antigravityProfile = (surface: "App" | "CLI") => ({
  identity: {
    product: "Antigravity",
    surface,
    edition: null,
    ownership: null,
    modelProviders: null,
  },
  review: review(
    "App and CLI customization discovery and plugin formats.",
    [
      discovery,
      "https://antigravity.google/docs/build-plugins/",
      "https://antigravity.google/docs/changelog/",
    ],
    [
      "Standalone IDE behavior is outside this profile.",
      "AXM reads selected Agent Plugins 1.0 skills and remote MCP definitions. It does not implement Antigravity overlays, plugin distribution or Agent Plugins 1.1 execution.",
    ],
  ),
  lifecycleQualifications: [],
});

const location = (
  scope: "project" | "user",
  path: string,
  shape: "file" | "directory",
  role: "primary" | "additional" = "primary",
  status: "canonical" | "compat" = "canonical",
): NativeReadLocation => ({
  scope,
  root: scope === "project" ? "project" : "home",
  path,
  shape,
  role,
  status,
  applicability: { kind: "always" },
  provenance: { kind: "capability-sources" },
});

const directories = (name: string) => [
  location("project", `.agents/${name}`, "directory"),
  location("user", `.gemini/config/${name}`, "directory"),
  ...[".agent", "_agents", "_agent"].map((root) =>
    location("project", `${root}/${name}`, "directory", "additional", "compat"),
  ),
];

const sharedConfigs = (file: string) =>
  (["project", "user"] as const).map((scope) => ({
    ...location(scope, scope === "project" ? `.agents/${file}` : `.gemini/config/${file}`, "file"),
    id: scope,
    shape: "file" as const,
    format: "json" as const,
    attribution: "shared" as const,
  }));

export const antigravitySkills = (surface: "App" | "CLI") =>
  ({
    native: {
      ...native,
      ...convention,
      notes:
        "A personal repository directory takes precedence over the workspace, then ~/.gemini/config/skills, ~/.agents/skills and built-ins. Workspace discovery walks up to the repository root." +
        (surface === "CLI"
          ? " CLI skills in ~/.gemini/antigravity-cli/skills and ~/.gemini/skills outrank these sources and bypass manifest exclusions."
          : ""),
      sources: [skills, discovery],
      review: review(
        "Project and personal skill roots and precedence.",
        [skills, discovery],
        [
          "AXM does not resolve discovery manifests or determine which same-name skill the client activates.",
        ],
      ),
      locations: [
        ...directories("skills"),
        location("user", ".agents/skills", "directory", "additional"),
        ...(surface === "CLI"
          ? [
              location("user", ".gemini/antigravity-cli/skills", "directory", "additional"),
              location("user", ".gemini/skills", "directory", "additional"),
            ]
          : []),
      ],
    },
    axm: {
      status: "supported",
      writer: null,
      verification: verified(
        "workspace/native-locations/resolves-declared-scope-and-captured-inputs",
        "Checks resolve shared skill paths. They do not establish host activation.",
      ),
    },
  }) as const satisfies Agent["capabilities"]["skill"];

export const antigravityMcp = {
  native: {
    ...native,
    ...convention,
    notes:
      "The App and CLI share mcpServers. Remote entries use Streamable HTTP with serverUrl or url. The legacy SSE transport is unsupported.",
    sources: [mcp],
    review: review(
      "Shared MCP paths, transports, activation and working directories.",
      [mcp],
      ["AXM cannot adopt arbitrary native filters, timeouts or authentication options."],
    ),
    transports: ["stdio", "http"],
    mcpEnvExpansion: { variables: "none", defaults: false },
    locations: sharedConfigs("mcp_config.json").map((config) => ({
      ...config,
      keyPath: ["mcpServers"] as const,
    })),
    entryDialect: {
      activationField: {
        required: { name: "disabled", enabled: false, disabled: true },
        accepted: [{ name: "disabled", enabled: false, disabled: true }, null],
      },
      stdio: {
        typeField: { required: null, accepted: [null] },
        command: "split",
        envKey: "env",
        cwdKey: "cwd",
      },
      remote: {
        typeField: { required: null, accepted: [null] },
        urlKey: { "streamable-http": "serverUrl" },
        urlAliases: { "streamable-http": ["url"] },
        headersKey: "headers",
      },
    },
  },
  axm: {
    status: "supported",
    writer: { config: { locationIds: ["project", "user"] } },
    verification: verified(
      "workspace/mcps/shared-native-writes-require-compatible-authority",
      "Checks cover shared configuration. Connections and tool calls require a running client.",
    ),
  },
} as const satisfies Agent["capabilities"]["mcp-server"];

export const antigravitySubagents = {
  native: {
    ...native,
    notes:
      "Clients discover agents/<name>.md and agents/<name>/agent.md. AXM preserves native frontmatter and does not translate tool names, dependencies or execution policies.",
    docs: [{ label: "Custom subagents", url: agents }],
    sources: [agents, discovery],
    review: review(
      "Custom agent discovery, roles and tool restrictions.",
      [agents, discovery],
      [
        "Workspace setup manages only project subagents. An explicit user-scope install can still write to ~/.gemini/config/agents. Dependencies must resolve from the projected location.",
      ],
      ["Supply native name and description frontmatter and set subagent: true for delegation."],
    ),
    locations: directories("agents"),
  },
  axm: {
    status: "supported",
    writer: null,
    verification: verified(
      "workspace/subagents/native-locations-respect-shape-and-proof",
      "Project and isolated user adapter checks cover file contents, ownership and withdrawal. They do not establish delegation or user-scope installation.",
    ),
  },
} as const satisfies Agent["capabilities"]["subagent"];

export const antigravityInstructions = {
  native: {
    ...native,
    ...convention,
    notes:
      "Standalone files accumulate from the launch directory up to the repository root. Opening a descendant file does not activate its rules. Modular files require a valid trigger. Each file is limited to 24,000 bytes after @[label](path) expansion.",
    sources: [rules, discovery],
    review: review(
      "Standalone and modular rules, upward discovery and per-file size limit.",
      [rules, discovery],
      [
        "AXM manages instruction regions. It does not author modular rules or model aggregate prompt budgets.",
      ],
    ),
    kind: "agents-md",
    locations: [
      location("project", "AGENTS.md", "file"),
      location("project", "GEMINI.md", "file", "additional"),
      location("project", ".agents/AGENTS.md", "file", "additional"),
      location("project", ".agents/GEMINI.md", "file", "additional"),
      location("user", ".gemini/config/AGENTS.md", "file"),
      location("user", ".gemini/config/GEMINI.md", "file", "additional"),
      location("user", ".gemini/AGENTS.md", "file", "additional"),
      location("user", ".gemini/GEMINI.md", "file", "additional"),
      ...directories("rules").map((directory) => ({ ...directory, role: "additional" as const })),
    ],
    nestedDiscovery: false,
    ancestorDiscovery: "repository-root",
    maxFileBytes: 24000,
    importSyntax: "at-link",
  },
  axm: {
    status: "supported",
    writer: null,
    verification: verified(
      "workspace/projections/native-regions-follow-planned-target",
      "Checks cover rendered file sizes and preservation. They do not establish prompt inclusion.",
    ),
  },
} as const satisfies Agent["instructions"];

const event = { sources: [hooks], lastVerified: "2026-12-15" } as const;
const noMatcher = { kind: "none-imperative", example: null, notes: null } as const;
const toolMatcher = { kind: "regex", example: "run_command", notes: null } as const;

export const antigravityHooks = {
  native: {
    ...native,
    notes:
      "Named hook groups also support PreInvocation and PostInvocation per model call. Neither maps to a single prompt or turn. Stop may continue the loop.",
    sources: [hooks],
    review: review(
      "Native command hooks and shared readers.",
      [hooks],
      [
        "Only events with corresponding AXM lifecycle points are mapped. Continuation and per-model-call decisions have no portable mapping.",
      ],
    ),
    mechanism: ["command-stdin"],
    locations: sharedConfigs("hooks.json"),
    events: [
      {
        ...event,
        nativeName: "SessionStart",
        canonical: "session.start",
        matcher: noMatcher,
        decision: [{ kind: "observe" }, { kind: "modify", operations: ["inject-context"] }],
      },
      {
        ...event,
        nativeName: "PreToolUse",
        canonical: "tool.pre",
        matcher: toolMatcher,
        decision: [
          { kind: "observe" },
          { kind: "block", outcomes: ["allow", "deny", "ask"] },
          { kind: "modify", operations: ["modify-input"] },
        ],
      },
      {
        ...event,
        nativeName: "PostToolUse",
        canonical: "tool.post",
        matcher: toolMatcher,
        decision: [{ kind: "observe" }, { kind: "modify", operations: ["modify-output"] }],
      },
      {
        ...event,
        nativeName: "Stop",
        canonical: "turn.end",
        matcher: noMatcher,
        decision: [{ kind: "observe" }],
      },
    ],
    tools: [{ ...event, nativeName: "run_command", canonical: "shell.exec" }],
    entryDialect: null,
  },
  axm: {
    status: "unsupported",
    writer: null,
    reason: "AXM does not write Antigravity's named hook groups.",
  },
} as const satisfies Agent["capabilities"]["hook"];

export const antigravityPermissions = (surface: "App" | "CLI") =>
  ({
    native: {
      ...native,
      scopes: ["user"],
      notes:
        surface === "App"
          ? "Manage permissions in the App settings."
          : "POSIX commands match literal token prefixes by default. Use regex: for regular expressions. Deny takes precedence over ask and allow.",
      sources: [permissions],
      review: review(`${surface} permission guidance.`, [permissions]),
      mechanism: surface === "App" ? ["ui-only"] : ["config-file"],
      locations:
        surface === "App"
          ? []
          : [
              {
                ...location("user", ".gemini/antigravity-cli/settings.json", "file"),
                id: "user",
                shape: "file",
                format: "json",
              },
            ],
      grammar:
        surface === "App"
          ? null
          : {
              style: "prefix",
              example: "command(axm)",
              notes: "Use regex: to opt into token regular expressions on POSIX.",
            },
      prerequisites: [],
      cliFlags: [],
    },
    axm: {
      status: "supported",
      writer: null,
      reason: "AXM suggests manual permission settings only.",
      verification: verified(
        "cli/agents/capabilities/describes-native-support-and-axm-integration",
        "Guidance only. AXM does not edit permission settings.",
      ),
    },
  }) as const satisfies Agent["permissions"];
