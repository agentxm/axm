import type { SetupOutcome, SetupPlanRow } from "@agentxm/workspace-features/configuration";

import type { Lines } from "../../../screen/doc.js";
import { initAgentScanDoc, initTitleDoc } from "../../../root/init/view.js";
const WHERE = "~/code/storefront";
/** The record as it opens: the title line and what the scan found. */
export const setupOpening = (preview = false): Lines => [
  ...initTitleDoc({ preview, where: WHERE, scope: "project" }),
  ...initAgentScanDoc({
    project: ["claude-code", "codex", "cursor", "grok-cli"],
    workstationOnly: ["opencode"],
    retiredAgents: [],
  }),
];

const settings: SetupPlanRow = {
  target: "axm.json",
  action: "create",
  detail: { _tag: "settings", agentIds: ["claude-code", "codex", "cursor", "grok-cli"] },
};
const gitignore: SetupPlanRow = {
  target: ".gitignore",
  action: "update",
  detail: { _tag: "gitignore" },
};

/** What setup would touch with instructions synced from the existing AGENTS.md. */
export const syncedPlan: ReadonlyArray<SetupPlanRow> = [
  settings,
  gitignore,
  {
    target: "AGENTS.md",
    action: "in sync",
    detail: { _tag: "instructionSource" },
    agentIds: ["codex", "cursor", "grok-cli"],
  },
  {
    target: "CLAUDE.md",
    action: "link",
    detail: { _tag: "instructionTarget", agentName: "Claude Code" },
  },
];

const agents = [
  { id: "claude-code", name: "Claude Code" },
  { id: "codex", name: "Codex" },
  { id: "cursor", name: "Grok Build Desktop" },
  { id: "grok-cli", name: "Grok Build CLI" },
];

/** The outcome fields every setup report carries, around the ones a frame varies. */
const outcomeBase = {
  planName: "Initialize workspace",
  planDescription: "Initialize project workspace",
  totalSteps: 0,
  readyCount: 0,
  warningCount: 0,
  errorCount: 0,
  appliedCount: 0,
  failedCount: 0,
  blockedCount: 0,
  steps: [],
  changed: false,
  defaultSkillInstalled: false,
  scope: "project",
  agents,
  scopeSupport: [],
  settingsPath: "axm.json",
  telemetryEnabled: false,
} satisfies Partial<SetupOutcome>;

const workspaceStep = {
  label: "Workspace configuration",
  status: "applied",
  artifact: {
    path: "axm.json",
    scope: "project",
    change: "created",
    targets: [
      { path: "axm.json", change: "created" },
      { path: "axm.lock", change: "created" },
      { path: ".gitignore", change: "updated" },
    ],
  },
} satisfies SetupOutcome["steps"][number];

const instructionsStep = {
  label: "Instruction files",
  status: "applied",
  artifact: {
    path: "AGENTS.md",
    scope: "project",
    change: "created",
    targets: [
      { path: "AGENTS.md", change: "unchanged" },
      { path: "CLAUDE.md", change: "created" },
    ],
  },
} satisfies SetupOutcome["steps"][number];

const skillStep = {
  label: "@agentxm/skills/axm",
  status: "applied",
  artifact: {
    path: "agent_extensions/registry.agentxm.ai/@agentxm/skills/axm",
    scope: "project",
    agents: ["claude-code", "codex", "cursor", "grok-cli"],
    version: "0.31.1",
    change: "created",
    targets: [
      { path: "agent_extensions/registry.agentxm.ai/@agentxm/skills/axm", change: "created" },
      { path: ".claude/skills/axm", change: "created", agentIds: ["claude-code"] },
      { path: ".agents/skills/axm", change: "created", agentIds: ["codex"] },
      { path: ".cursor/skills/axm", change: "created", agentIds: ["cursor"] },
      { path: ".grok/skills/axm", change: "created", agentIds: ["grok-cli"] },
    ],
  },
} satisfies SetupOutcome["steps"][number];

export const initializedOutcome: SetupOutcome = {
  ...outcomeBase,
  outcome: "applied",
  status: "initialized",
  changed: true,
  defaultSkillInstalled: true,
  totalSteps: 3,
  appliedCount: 3,
  steps: [workspaceStep, instructionsStep, skillStep],
  message: "Initialized with agents: Claude Code, Codex, Grok Build Desktop, Grok Build CLI",
  scopeSupport: [
    {
      type: "hook",
      label: "Hook",
      placement: "per-agent",
      outcomes: [
        {
          target: "agent",
          agentId: "grok-cli",
          agentName: "Grok Build CLI",
          status: "unsupported",
          reasonCode: "axm-capability-unavailable",
          reason: "AXM has no Grok Build CLI hook writer.",
        },
      ],
    },
  ],
};

export const previewOutcome: SetupOutcome = {
  ...outcomeBase,
  outcome: "previewed",
  status: "preview",
  message: "Initialization plan ready",
  agentCandidates: [
    ...agents.map((agent) => ({
      ...agent,
      state: "selected" as const,
      projectDetected: true,
      userDetected: false,
    })),
    {
      id: "opencode",
      name: "OpenCode",
      state: "available",
      projectDetected: false,
      userDetected: true,
    },
  ],
  previewDefaults: {
    agents: "detected",
    instructions: { enabled: true, fileName: "AGENTS.md" },
  },
};

export const setupNext = [{ description: "Discover recommended extensions", cmd: "axm discover" }];
