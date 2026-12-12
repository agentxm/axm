import {
  ask,
  writeNote,
  count,
  headlineDoc,
  Output,
  askFailureFields,
  type AskFailure,
  type AskFailureWording,
} from "./screen/index.js";
/**
 * CLI implementation of the workspace-initialization interaction port.
 *
 * Owns the setup prompts and every piece of setup presentation wording: the
 * agent scan line, retired-agent warnings, the plan ledger, and the apply
 * gate. Prompt cancellations map into the kernel-owned
 * `WorkspaceInitializationCancelled`.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Prompt } from "effect/cli";

import {
  WorkspaceInitializationCancelled,
  configurationRefused,
  WorkspaceInitializationInteraction,
  type InstructionSourceChoice,
  type WorkspaceInitializationInteractionService,
} from "@agentxm/workspace-features/configuration";
import type { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { setupTelemetryMode, setupTelemetryNotice } from "./root/setup/telemetry-notice.js";
import { setupAgentScanDoc, setupPlanDoc } from "./root/setup/view.js";

const selectAgentsMessage = "Select agents to configure";
const confirmInstructionSyncMessage = "Sync instructions to the selected agents?";
const selectInstructionSourceMessage = "Instructions source";
const customInstructionSourceMessage = "Instructions file name (relative to project root)";
const confirmSetupPlanMessage = (agentCount: number) =>
  agentCount === 0 ? "Set up without agents?" : `Apply setup for ${count(agentCount, "agent")}?`;

/** Which agents the scan found, and which of them a person already chose. */
type AgentFacts = Parameters<WorkspaceInitializationInteractionService["selectAgents"]>[0];

/**
 * Workstation evidence alone does not enroll an agent in a project.
 * Effect adds two bulk actions, so keep at least one actual agent visible.
 */
export const selectAgentsPrompt = (facts: AgentFacts, rows: number) => {
  const initial = new Set([...facts.configuredIds, ...facts.suggestedIds]);
  return Prompt.MultiSelect({
    message: `${selectAgentsMessage}\n${String(initial.size)} preset. Space toggle, Enter submit`,
    inverseSelection: "Invert",
    maxPerPage: Math.max(3, Math.min(12, rows - 4)),
    choices: facts.allAgents.map((agent) => ({
      title: agent.name,
      value: agent.id,
      description: [
        ...(facts.configuredIds.includes(agent.id) ? ["configured"] : []),
        ...(facts.projectDetectedIds.includes(agent.id) ? ["project"] : []),
        ...(facts.userDetectedIds.includes(agent.id) ? ["workstation"] : []),
        ...(agent.skills === undefined ? ["skills unsupported"] : []),
      ].join(", "),
      selected: initial.has(agent.id),
    })),
  });
};

export const setupPlanPrompt = (agentCount: number) =>
  Prompt.Confirm({ message: confirmSetupPlanMessage(agentCount), initial: agentCount > 0 });

export const instructionSyncPrompt = (
  options: Parameters<WorkspaceInitializationInteractionService["confirmInstructionSync"]>[0],
) =>
  Prompt.Confirm({
    message:
      options.targetFiles.length === 0
        ? `Enable instruction sync for future agents using ${options.defaultFileName} by default?`
        : `Default source ${options.defaultFileName}. Agent files: ${options.targetFiles.join(", ")}.\n${confirmInstructionSyncMessage}`,
    initial: options.enabled,
  });

export const instructionSourcePrompt = (
  defaultFileName: string,
  choices: ReadonlyArray<InstructionSourceChoice>,
  rows: number,
) =>
  Prompt.Select({
    message: selectInstructionSourceMessage,
    maxPerPage: Math.max(2, Math.min(10, rows - 3)),
    choices: [
      ...choices.map((choice) => ({
        title: `${choice.fileName}  ${choice.exists ? count(choice.lines, "line") : "new"}${choice.fileName === defaultFileName ? " (recommended)" : ""}`,
        value: choice.fileName,
        selected: choice.fileName === defaultFileName,
      })),
      { title: "Other...", description: "type a file name", value: undefined },
    ],
  });

export const customSourcePrompt = Prompt.String({
  message: customInstructionSourceMessage,
  validate: (raw) => {
    const fileName = raw.trim();
    if (!fileName) return Effect.fail("Enter a file name, such as docs/AGENTS.md.");
    return /^([/\\]|[A-Za-z]:)/.test(fileName)
      ? Effect.fail("Enter a path relative to the project root.")
      : Effect.succeed(fileName);
  },
});

const cancelled = (error: { readonly message: string }) =>
  Effect.fail(new WorkspaceInitializationCancelled({ message: error.message }));

const setupWording: AskFailureWording = {
  configuration: "Workspace interaction configuration could not be read.",
  output: "The workspace setup interaction could not be displayed.",
};

/**
 * Carry a prompt-guard envelope into the feature's refusal; the
 * boundary conversion back is a field copy, so the rendered envelope stays
 * byte-identical. A cancellation passes through as itself.
 */
const toInteractionFailure = (
  error: AskFailure | WorkspaceInitializationCancelled,
): OperationRefused | WorkspaceInitializationCancelled =>
  error instanceof WorkspaceInitializationCancelled
    ? error
    : configurationRefused(askFailureFields(error, setupWording));

export const WorkspaceInitializationInteractionLive = Layer.effect(
  WorkspaceInitializationInteraction,
  Effect.gen(function* () {
    const screen = yield* Output;

    return {
      selectAgents: (facts) =>
        Effect.flatMap(screen.facts, ({ rows }) =>
          ask(screen, selectAgentsPrompt(facts, rows), { message: selectAgentsMessage }),
        ).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      confirmInstructionSync: (options) =>
        ask(screen, instructionSyncPrompt(options), {
          message: confirmInstructionSyncMessage,
        }).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      selectInstructionSource: ({ defaultFileName, choices }) =>
        Effect.gen(function* () {
          const { rows } = yield* screen.facts;
          const source = yield* ask(
            screen,
            instructionSourcePrompt(defaultFileName, choices, rows),
            {
              message: selectInstructionSourceMessage,
            },
          );
          return (
            source ??
            (yield* ask(screen, customSourcePrompt, { message: customInstructionSourceMessage }))
          );
        }).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      confirmSetupPlan: (agentCount) =>
        Effect.gen(function* () {
          const notice = setupTelemetryNotice(yield* setupTelemetryMode);
          yield* writeNote(screen, headlineDoc("dim", notice));
          if (agentCount === 0)
            yield* writeNote(
              screen,
              headlineDoc("warn", "No agents selected. AXM will skip agent-specific locations."),
            );
          return yield* ask(screen, setupPlanPrompt(agentCount), {
            message: confirmSetupPlanMessage(agentCount),
          });
        }).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      presentAgentScan: (scan) =>
        writeNote(screen, setupAgentScanDoc(scan)).pipe(
          Effect.mapError((cause) =>
            configurationRefused({
              category: "internal",
              detail: "The agent scan could not be displayed.",
              cause,
            }),
          ),
        ),
      presentSetupPlan: (rows) =>
        writeNote(screen, setupPlanDoc(rows)).pipe(
          Effect.mapError((cause) =>
            configurationRefused({
              category: "internal",
              detail: "The setup plan could not be displayed.",
              cause,
            }),
          ),
        ),
    } satisfies WorkspaceInitializationInteractionService;
  }),
);
