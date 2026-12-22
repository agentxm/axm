import { reviewedHooks, regex, nativeEvent, beforeTool, afterTool } from "./hook-events.js";
/** The App and CLI share customization files, independently of how each is detected. */
import type { Agent, NativeReadLocation } from "../schema.js";

const discovery = "https://antigravity.google/docs/customization-discovery/";
const skills = "https://antigravity.google/docs/skills/";
const rules = "https://antigravity.google/docs/rules/";
const mcp = "https://antigravity.google/docs/mcp/";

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
      "AXM does not implement Antigravity overlays or plugin distribution.",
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

export const antigravityHooks = {
  native: {
    ...native,
    notes: "The App and CLI share named command groups with camelCase input and output.",
    locations: sharedConfigs("hooks.json"),
    entryDialect: null,
    ...reviewedHooks({
      reviewedAt: "2026-12-21",
      protocol: "antigravity",
      sources: ["https://antigravity.google/docs/hooks/"],
      mechanism: ["command-stdin"],
      conditions: ["User and workspace hooks. Windows commands run under cmd.exe."],
      limitations: ["Invocation events may occur repeatedly in one turn."],
      tools: { run_command: "shell" },
      events: [
        nativeEvent("SessionStart", "Before the first model invocation in a new session", {
          frequency: "Once per new conversation",
          effects: ["add-context"],
          output: "Inject initial context steps.",
        }),
        beforeTool("PreToolUse", {
          matcher: regex("run_command"),
          input: ["toolCall.id", "toolCall.name", "toolCall.args", "stepIdx"],
          effects: ["deny-call", "ask-approval", "rewrite-input"],
          output:
            "Exit zero with decision deny to prevent dispatch. overwrite merges arguments. Ask respects saved grants.",
          failure: {
            timeout: "proceed",
            launchError: "proceed",
            abnormalTermination: "proceed",
            invalidOutput: "proceed",
          },
          limitations: ["Exit 2 is an execution failure, not a denial."],
        }),
        afterTool("PostToolUse", {
          matcher: regex("run_command"),
          input: ["toolCall.id", "toolCall.name", "toolCall.args", "result", "error", "stepIdx"],
          effects: ["replace-result"],
          output: "overwriteResult replaces text before delivery.",
          precedence: "Later hooks see earlier replacements.",
        }),
        nativeEvent("PreInvocation", "Before each model request", {
          frequency: "Per invocation",
          effects: ["add-context", "stop-agent"],
          output: "injectSteps supplies steps. terminationBehavior can terminate the turn.",
        }),
        nativeEvent("PostInvocation", "After a model invocation", {
          frequency: "Per invocation",
          effects: ["add-context", "stop-agent"],
          output: "injectSteps and terminationBehavior control subsequent work.",
        }),
        nativeEvent("Stop", "Agent attempts to stop", {
          input: ["fullyIdle", "continuationActive"],
          effects: ["request-continuation"],
          output: "decision continue and a reason re-enter the loop with system feedback.",
        }),
      ],
    }),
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
