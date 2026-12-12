import {
  ask,
  writeNote,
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
const instructionSyncNote = "Updates agent instruction files such as AGENTS.md and CLAUDE.md.";
const selectInstructionSourceMessage = "Instructions source";
const instructionSourceNote =
  "AXM will sync its contents to the selected agents' instruction files.";
const customInstructionSourceMessage = "Instructions file name";
const customInstructionSourceNote =
  "Relative to the project root. Created when instruction content is available.";
const confirmSetupPlanMessage = "Apply setup?";

/** Which agents the scan found, and which of them a person already chose. */
type AgentFacts = Parameters<WorkspaceInitializationInteractionService["selectAgents"]>[0];

/**
 * Every supported agent, each with what the scan knows about it. Agents that
 * are configured, found in the project, or suggested open picked.
 */
export const selectAgentsPrompt = (facts: AgentFacts, rows = 24) =>
  Prompt.MultiSelect({
    message: selectAgentsMessage + " (space to toggle, enter to continue)",
    maxPerPage: Math.max(3, Math.min(12, rows - 6)),
    choices: facts.allAgents.map((agent) => ({
      title: agent.name,
      value: agent.id,
      description: [
        ...(facts.configuredIds.includes(agent.id) ? ["configured"] : []),
        ...(facts.projectDetectedIds.includes(agent.id) ? ["detected in project"] : []),
        ...(facts.userDetectedIds.includes(agent.id) ? ["detected on workstation"] : []),
        ...(facts.suggestedIds.includes(agent.id) ? ["suggested"] : []),
        agent.skills === undefined
          ? "skills: unsupported"
          : `skills: ${
              agent.skills.locations
                .filter((location) => location.scope === "project")
                .map((location) => location.path)
                .join(", ") || "location unverified"
            }`,
      ].join(", "),
      ...(facts.configuredIds.includes(agent.id) || facts.suggestedIds.includes(agent.id)
        ? { selected: true }
        : {}),
    })),
  });

export const setupPlanPrompt = (notice: string) =>
  Prompt.Confirm({ message: `${notice}\n${confirmSetupPlanMessage}`, initial: true });

export const instructionSyncPrompt = (enabled: boolean) =>
  Prompt.Confirm({
    message: `${instructionSyncNote}\n${confirmInstructionSyncMessage}`,
    initial: enabled,
  });

export const instructionSourcePrompt = (
  defaultFileName: string,
  choices: ReadonlyArray<InstructionSourceChoice>,
) =>
  Prompt.Select({
    message: `${instructionSourceNote}\n${selectInstructionSourceMessage}`,
    choices: [
      ...choices.map((choice) => ({
        title: choice.fileName,
        description: [
          ...(choice.fileName === defaultFileName ? ["recommended"] : []),
          choice.exists ? `existing, ${choice.lines} lines` : "created when content is available",
        ].join(", "),
        value: choice.fileName,
        selected: choice.fileName === defaultFileName,
      })),
      { title: "Other...", description: "type a file name", value: undefined },
    ],
  });

export const customSourcePrompt = Prompt.String({
  message: `${customInstructionSourceNote}\n${customInstructionSourceMessage}`,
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
        ask(screen, selectAgentsPrompt(facts), { message: selectAgentsMessage }).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      confirmInstructionSync: ({ enabled }) =>
        ask(screen, instructionSyncPrompt(enabled), {
          message: confirmInstructionSyncMessage,
        }).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      selectInstructionSource: ({ defaultFileName, choices }) =>
        Effect.gen(function* () {
          const source = yield* ask(screen, instructionSourcePrompt(defaultFileName, choices), {
            message: selectInstructionSourceMessage,
          });
          return (
            source ??
            (yield* ask(screen, customSourcePrompt, { message: customInstructionSourceMessage }))
          );
        }).pipe(
          Effect.catchTag("QuestionCancelled", cancelled),
          Effect.mapError(toInteractionFailure),
        ),
      confirmSetupPlan: () =>
        Effect.gen(function* () {
          const notice = setupTelemetryNotice(yield* setupTelemetryMode);
          return yield* ask(screen, setupPlanPrompt(notice), {
            message: `${notice}\n${confirmSetupPlanMessage}`,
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
