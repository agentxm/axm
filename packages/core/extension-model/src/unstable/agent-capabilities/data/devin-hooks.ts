import {
  regex,
  nativeEvent,
  beforeTool,
  afterTool,
  sessionStart,
  promptSubmit,
  permissionRequest,
  stop,
} from "./hook-events.js";

/** The CLI and Desktop refer to the same Devin Local event and configuration reference. */
export const devinHookLocations = [
  {
    id: "project",
    scope: "project",
    root: "project",
    path: ".devin/hooks.v1.json",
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
    keyPath: [],
    gitignored: false,
  },
  {
    id: "project-additional-1",
    scope: "project",
    root: "project",
    path: ".devin/config.json",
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
    keyPath: ["hooks"],
    gitignored: false,
  },
  {
    id: "project-additional-2",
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
    keyPath: ["hooks"],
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
    keyPath: ["hooks"],
    gitignored: false,
  },
] as const;

export const devinHookFacts = {
  tools: {
    exec: "shell",
    read: "file.read",
    write: "file.modify",
    edit: "file.modify",
    apply_patch: "file.modify",
    webfetch: "web.fetch",
  },
  events: [
    beforeTool("PreToolUse", {
      matcher: regex("exec|edit"),
      effects: ["deny-call", "rewrite-input"],
      output: "decision block or exit 2 prevents execution. updatedInput merges arguments.",
      failure: { timeout: "proceed", abnormalTermination: "proceed", invalidOutput: "proceed" },
    }),
    afterTool("PostToolUse", {
      matcher: regex("exec|edit"),
      effects: ["add-context"],
      output: "hookSpecificOutput.additionalContext adds agent context.",
      limitations: [
        "tool_response reports success, output and error. prompt_id identifies a turn, not a call.",
      ],
    }),
    permissionRequest({
      matcher: regex("exec"),
      effects: ["grant-approval", "deny-approval"],
      output: "decision approve or block resolves the pending approval.",
    }),
    promptSubmit({
      canonical: "UserPromptSubmit",
      effects: ["add-context"],
      output: "hookSpecificOutput.additionalContext augments the submission.",
    }),
    sessionStart("Startup or resume", {
      effects: ["add-context"],
      output: "hookSpecificOutput.additionalContext supplies initial context.",
      limitations: ["Cloud startup may overlap execution."],
    }),
    nativeEvent("SessionTitle", "New local session title generated"),
    nativeEvent("SessionEnd", "Local session ends"),
    stop({
      effects: ["request-continuation"],
      output: "Blocking requests further work. Check stop_hook_active to avoid looping.",
    }),
    nativeEvent("PreCompact", "Before compacting context"),
    nativeEvent("PostCompaction", "Following successful compaction"),
  ],
} as const;
