import * as textFormat from "../../screen/paint-text.js";
import type {
  SetupAgentScan,
  SetupArtifactTarget,
  SetupOutcome,
  SetupPlanDetail,
  SetupPlanRow,
} from "@agentxm/workspace-features/configuration";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";

import type { VerbosityLevel } from "../../cli-flags/index.js";
import type { Field, Lines, LedgerColumn, LedgerRow, Mark } from "../../screen/index.js";
import {
  artifactChange,
  artifactChangeMark,
  celebration,
  list,
  count,
  emphatic,
  factParts,
  discoveryDoc,
  headingDoc,
  ledgerViewPolicy,
  NO_CHANGES_MADE,
  suggestionsDoc,
  titleDoc,
} from "../../screen/index.js";
import { agentDisplayName, verdictDoc } from "../../operation-view.js";
import { projectDirectoryName } from "../../project-name.js";

/**
 * The title line setup opens with, like every command whose result carries a
 * ledger: what it is doing and where, stated once so no row repeats it.
 */
export const initTitleDoc = (args: {
  readonly preview: boolean;
  /** Only a person starting setup directly gets a greeting. */
  readonly welcome?: boolean;
  /** The directory setup acts in; the title names a project by its last segment. */
  readonly where: string;
  readonly scope: WorkspaceScope;
}): Lines => {
  const project = args.scope === "project" ? projectDirectoryName(args.where) : undefined;
  return [
    ...(args.welcome && !args.preview
      ? [
          textFormat.headline({
            tone: "neutral",
            text: [celebration("welcome", "Welcome to AXM!")],
          }),
        ]
      : []),
    ...titleDoc(args.preview ? "Previewing initialization" : "Initializing workspace", {
      scope: args.scope,
      ...(project === undefined ? {} : { project }),
    }),
  ];
};

/**
 * What the scan found, as the first line of the record: it reads like the
 * answers that follow it, with how much it found at the value column.
 */
export const initAgentScanDoc = (scan: SetupAgentScan): Lines => [
  ...discoveryDoc(
    `Detected ${count(scan.project.length + scan.workstationOnly.length, "agent")}`,
    factParts([
      `${String(scan.project.length)} in project`,
      `${String(scan.workstationOnly.length)} on this computer only`,
    ]),
  ),
  ...scan.retiredAgents.map((agent) =>
    textFormat.callout({
      tone: "warn",
      title: `${agent.name} is retired and was not selected automatically.`,
      children: [
        textFormat.paragraph({ text: `To opt in, run \`axm init --agent ${agent.id}\`.` }),
      ],
    }),
  ),
];

const planColumns: ReadonlyArray<LedgerColumn> = [
  { header: "Target", role: "name" },
  { header: "Plan", role: "fixed", priority: "required" },
  { header: "Detail", role: "elastic", priority: "optional" },
];

/** The mark and the word a plan row carries for what setup would do to its target. */
const planAction = (
  action: SetupPlanRow["action"],
): { readonly mark: Mark; readonly word: string } => {
  switch (action) {
    case "create":
      return { mark: "create", word: "create" };
    case "update":
      return { mark: "update", word: "update" };
    case "in sync":
      return { mark: "unchanged", word: "keep" };
    case "link":
      return { mark: "create", word: "link" };
    case "copy":
      return { mark: "create", word: "copy" };
    case "remove":
      return { mark: "remove", word: "remove" };
    case "skip":
      return { mark: "unchanged", word: "skip" };
    case "blocked":
      return { mark: "blocked", word: "blocked" };
    case "warning":
      return { mark: "warn", word: "warning" };
  }
};

const planDetail = (detail: SetupPlanDetail): string => {
  switch (detail._tag) {
    case "nativeOutputConcern":
      if (detail.concern.kind === "broken-link")
        return `Missing target ${detail.concern.target}. Remove only this link if it is a leftover, or restore its target if intentional.`;
      if (detail.concern.kind === "unreadable")
        return `Could not inspect entry (${detail.concern.reason}).`;
      return `Also read at ${detail.concern.otherPath} by ${detail.concern.agentIds.join(", ")}.`;
    case "settings": {
      const agents =
        detail.agentIds.length === 0
          ? "No agents selected"
          : `Selected ${list(detail.agentIds.map(agentDisplayName))}`;
      if (detail.instructionFiles === undefined) return agents;
      return detail.instructionFiles === false
        ? `${agents}. Instruction sync off`
        : `${agents}. Sync from ${detail.instructionFiles.fileName}`;
    }
    case "gitignore":
      return "Ignore local AXM files and temporary package files";
    case "instructionSource":
      return detail.deferred
        ? "Sync enabled. Waiting for content"
        : detail.seededFrom === undefined
          ? "source"
          : `seeded from ${detail.seededFrom}`;
    case "instructionTarget":
      return detail.seededAlias
        ? `${detail.agentName}: link to the new instruction source`
        : detail.blocked
          ? `${detail.agentName}: file differs and AXM has no record of writing it. Rerun with --replace-unrecorded to overwrite it`
          : detail.agentName;
    case "missingInstructionConvention":
      return "no standard instruction file";
    case "bundledSkill":
      return detail.reason ?? "bundled AXM skill";
    case "acceptedResolution":
      return "Locked extension versions";
  }
};

/** The plan ledger the apply gate asks about: one row per target setup would touch. */
export const initPlanDoc = (rows: ReadonlyArray<SetupPlanRow>): Lines => [
  textFormat.ledger({
    columns: planColumns,
    rows: rows.map((row) => {
      const action = planAction(row.action);
      const detail = planDetail(row.detail);
      const consumers =
        row.detail._tag === "instructionTarget"
          ? undefined
          : row.agentIds?.map(agentDisplayName).join(", ");
      return {
        mark: action.mark,
        cells: [
          row.target,
          action.word,
          consumers === undefined ? detail : `${detail}: ${consumers}`,
        ],
      };
    }),
  }),
];

/** Use short rows only when they account for every change in the plan. */
export const workspaceChangesDoc = (rows: ReadonlyArray<SetupPlanRow>, verbose: boolean): Lines => {
  const heading = (body: Lines) => headingDoc("Workspace changes", body);
  const fields: Field[] = [];
  const full = () => heading(initPlanDoc(rows));
  if (verbose) return full();
  const bundle = rows.find((row) => row.detail._tag === "bundledSkill");
  for (const row of rows) {
    const { target, action, detail } = row;
    if (action === "create" && detail._tag === "settings") {
      const agents = detail.agentIds.map(agentDisplayName);
      const instructions = detail.instructionFiles;
      const configure = agents.length ? `Configure ${list(agents)}` : "Configure without agents";
      if (
        instructions &&
        !rows.some(
          (row) => row.target === instructions.fileName && row.detail._tag === "instructionSource",
        )
      )
        return full();
      fields.push({
        mark: "create",
        label: target,
        value: instructions === false ? `${configure}. Instruction sync off` : configure,
      });
    } else if (
      action === "create" &&
      detail._tag === "bundledSkill" &&
      detail.reason === undefined
    ) {
      // Native links are part of the same install. Existing or blocked targets keep the full ledger.
      if (row === bundle)
        fields.push({ mark: "create", label: "axm", value: "Install bundled AXM skill" });
    } else if (action === "create" && detail._tag === "acceptedResolution") {
      fields.push({ mark: "create", label: target, value: "Lock extension versions" });
    } else if (
      action === "skip" &&
      detail._tag === "instructionSource" &&
      detail.deferred &&
      !detail.seededFrom
    ) {
      fields.push({ mark: "deferred", label: target, value: "Sync when content is available" });
    } else return full();
  }
  return heading([textFormat.fields({ fields, compact: true })]);
};

const resultColumns: ReadonlyArray<LedgerColumn> = [
  { header: "Target", role: "name" },
  { header: "Status", role: "fixed", priority: "required" },
  { header: "Detail", role: "elastic", priority: "optional" },
];

/**
 * One row per file the workspace now occupies; a file an agent reads names
 * that agent. A versioned extension, such as the bundled skill, is named by its
 * identity and version rather than its long path, so the name column stays
 * within the record's key lane.
 */
const resultRows = (result: SetupOutcome): ReadonlyArray<LedgerRow> => {
  const agentName = (id: string): string =>
    result.agents.find((agent) => agent.id === id)?.name ?? id;
  return result.steps.flatMap((step) =>
    (step.artifact?.targets ?? []).map((target: SetupArtifactTarget, index): LedgerRow => {
      const version = index === 0 ? step.artifact?.version : undefined;
      if (
        target.change === "unchanged" &&
        target.detail?._tag === "instructionSource" &&
        target.detail.deferred
      )
        return { mark: "info", cells: [target.path, "deferred", "Sync enabled. No content yet"] };
      return {
        mark: artifactChangeMark(target.change),
        cells: [
          version === undefined ? target.path : step.label,
          artifactChange(target.change),
          version === undefined ? (target.agentIds ?? []).map(agentName).join(", ") : version,
        ],
      };
    }),
  );
};

/** How many files the apply created and changed, as the verdict's aside counts them. */
const changeTally = (rows: ReadonlyArray<LedgerRow>): ReadonlyArray<string> =>
  (["created", "updated", "removed"] as const).flatMap((change) => {
    const value = rows.filter((row) => row.mark === artifactChangeMark(change)).length;
    return value === 0 ? [] : [`${String(value)} ${artifactChange(change)}`];
  });

/**
 * The extension types the configured agents cannot take in this scope. What
 * every agent supports needs no mention, so only the limits are listed, one
 * aside to a line.
 */
const scopeLimitsDoc = (result: SetupOutcome): Lines => {
  const limits = result.scopeSupport.flatMap((category) =>
    category.outcomes
      .filter(
        (outcome) =>
          outcome.status !== "supported" && outcome.reasonCode !== "no-configured-agents",
      )
      .map((outcome) => `${category.label}: ${outcome.reason}`),
  );
  if (limits.length === 1) return [textFormat.headline({ tone: "info", text: limits[0] ?? "" })];
  return limits.length === 0
    ? []
    : [
        textFormat.callout({
          tone: "info",
          title: `Some extension types are limited ${result.scope === "project" ? "for this project" : "for this user"}`,
          children: limits.map((limit) => textFormat.paragraph({ tone: "dim", text: limit })),
        }),
      ];
};

/** Subagent files already present for a configured agent, which setup leaves alone. */
const existingSubagentsDoc = (
  result: SetupOutcome,
  displayDirectory: (directory: string) => string,
): Lines => {
  const found = (result.subagentFiles ?? []).filter((summary) => summary.files.length > 0);
  return found.length === 0
    ? []
    : [
        textFormat.callout({
          tone: "info",
          title: "Existing subagent files were left as they are",
          children: found.map((summary) =>
            textFormat.paragraph({
              tone: "dim",
              text: `${summary.agentName}: ${count(summary.files.length, "file")} in ${displayDirectory(summary.subagentDir)}`,
            }),
          ),
        }),
      ];
};

/** Warnings the report carries, such as a workspace set up with no coding agents. */
const warningsDoc = (result: SetupOutcome): Lines =>
  result.steps.flatMap((step) =>
    step.status === "warning" && step.message !== undefined
      ? [
          textFormat.callout({
            tone: "warn",
            title: `${step.nativeOutputIssue === undefined ? "" : `${step.label}: `}${step.message}${step.nativeOutputIssue === "broken-link" ? " Remove only this link if it is a leftover, or restore its target if intentional." : ""}`,
          }),
        ]
      : [],
  );

const agentsPhrase = (agents: number): string =>
  agents === 0 ? "with no coding agents" : `for ${count(agents, "agent")}`;

/** Which default a preview took for its agents, when it was not told them. */
const previewDefaultPhrase = (result: SetupOutcome): string | undefined => {
  switch (result.previewDefaults?.agents) {
    case "detected": {
      const detected =
        result.agentCandidates?.filter((agent) => agent.projectDetected || agent.userDetected) ??
        [];
      const unselected = detected.filter(
        (agent) => !result.agents.some(({ id }) => id === agent.id),
      );
      if (unselected.length === 0) return "using detected agents";
      const excluded = unselected.map((agent) => {
        if (agent.state === "retired") return `${agent.name} (retired)`;
        if (!agent.projectDetected && result.scope === "project")
          return `${agent.name} (workstation only)`;
        if (!agent.userDetected && result.scope === "user") return `${agent.name} (project only)`;
        return agent.name;
      });
      return `${String(result.agents.length)} of ${String(detected.length)} detected agents selected. Excluded ${list(excluded)}`;
    }
    case "configured":
      return result.agents.length === 0 ? "no agents configured" : "using configured agents";
    case "choice-required":
      return "choose agents before unattended initialization";
    case "explicit":
    case undefined:
      return undefined;
  }
};

export const initApprovalRequiredDoc = (
  missing: ReadonlyArray<string> = ["--scope", "--agent", "--yes"],
): Lines =>
  verdictDoc({
    ledger: false,
    tone: "warn",
    verdict: "Initialization is blocked",
    aside: [NO_CHANGES_MADE],
    reason: `Review the preview first. Unattended initialization requires ${list(missing)}.`,
    blocked: true,
  });

export const initResultDoc = (
  result: SetupOutcome,
  options: {
    readonly settingsExist: boolean;
    readonly verbosity: VerbosityLevel;
    readonly suggestions: ReadonlyArray<SuggestedAction>;
    readonly displayDirectory: (directory: string) => string;
  },
): Lines => {
  const { quiet, detailed } = ledgerViewPolicy(options.verbosity);
  const next = quiet ? [] : suggestionsDoc(options.suggestions);
  switch (result.status) {
    case "cancelled":
      return [
        textFormat.headline({
          tone: "warn",
          text: "Cancelled",
          aside: factParts([NO_CHANGES_MADE]),
        }),
      ];
    case "approval-required":
      return [...initApprovalRequiredDoc(), ...next];
    case "already-initialized":
      return [textFormat.headline({ tone: "ok", text: result.message ?? "" }), ...next];
    case "preview":
      return [
        textFormat.headline({
          tone: result.blockedCount > 0 ? "warn" : "neutral",
          text: emphatic(
            result.blockedCount > 0
              ? "Initialization preview has blocked targets"
              : options.settingsExist
                ? "Would complete instruction settings"
                : `Would initialize workspace ${agentsPhrase(result.agents.length)}`,
          ),
          aside: factParts([previewDefaultPhrase(result), NO_CHANGES_MADE]),
        }),
        ...(quiet ? [] : scopeLimitsDoc(result)),
        ...next,
      ];
    case "initialized": {
      const rows = resultRows(result);
      const message = options.settingsExist
        ? (result.message ?? "Completed instruction settings")
        : result.agents.length === 0
          ? "Initialized workspace without agents"
          : `Initialized workspace for ${list(result.agents.map(({ name }) => name))}`;
      const newWorkspace =
        !quiet &&
        !options.settingsExist &&
        result.outcome === "applied" &&
        result.agents.length > 0 &&
        result.warningCount === 0 &&
        result.blockedCount === 0 &&
        !rows.some((row) => row.mark === "remove");
      const visible = detailed
        ? rows
        : rows.filter((row) => row.mark === "info" || row.mark === "remove");
      return [
        textFormat.headline({
          tone: "ok",
          verdict: true,
          text: newWorkspace ? [celebration("initialized", message)] : emphatic(message),
          aside: factParts(changeTally(rows)),
        }),
        ...warningsDoc(result),
        ...(quiet ? [] : scopeLimitsDoc(result)),
        ...(quiet || visible.length === 0
          ? []
          : [textFormat.ledger({ columns: resultColumns, rows: visible })]),
        ...(quiet ? [] : existingSubagentsDoc(result, options.displayDirectory)),
        ...next,
      ];
    }
  }
};
