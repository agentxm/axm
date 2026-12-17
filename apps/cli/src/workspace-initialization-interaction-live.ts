import {
  ask,
  writeNote,
  count,
  headlineDoc,
  multiSelectHelp,
  multiSelectOptions,
  Output,
  askFailureFields,
  type AskFailure,
  type QuestionCancelled,
} from "./screen/index.js";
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
import { initTelemetryMode, initTelemetryNotice } from "./root/init/telemetry-notice.js";
import { initAgentScanDoc, initPlanDoc } from "./root/init/view.js";

const selectAgentsMessage = "Select agents to configure";
const confirmInstructionSyncMessage = "Sync instructions to the selected agents?";
const selectInstructionSourceMessage = "Instructions source";
type PlanTarget = Parameters<WorkspaceInitializationInteractionService["confirmSetupPlan"]>[0];

const confirmSetupPlanMessage = (target: PlanTarget) =>
  target === "instructions"
    ? "Complete instruction settings?"
    : target === 0
      ? "Initialize without agents?"
      : `Initialize workspace for ${count(target, "agent")}?`;

/** Which agents the scan found, and which of them a person already chose. */
type AgentFacts = Parameters<WorkspaceInitializationInteractionService["selectAgents"]>[0];

export const selectAgentsPrompt = (facts: AgentFacts, rows: number) => {
  const initial = new Set([...facts.configuredIds, ...facts.suggestedIds]);
  return Prompt.MultiSelect({
    ...multiSelectOptions(
      `${selectAgentsMessage} (${String(initial.size)} preselected)`,
      count(facts.allAgents.length, "agent"),
      rows,
    ),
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

export const initPlanPrompt = (target: PlanTarget) =>
  Prompt.Confirm({ message: confirmSetupPlanMessage(target), initial: target !== 0 });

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
  Prompt.AutoComplete({
    message: selectInstructionSourceMessage,
    maxPerPage: Math.max(1, rows - 3),
    choices: [
      ...choices.map((choice) => ({
        title: `${choice.fileName}  ${choice.exists ? count(choice.lines, "line") : "new"}${choice.fileName === defaultFileName ? " (recommended)" : ""}`,
        value: choice.fileName,
        selected: choice.fileName === defaultFileName,
      })),
      { title: "Other...", description: "type a file name", value: undefined },
    ],
  }).pipe(
    Prompt.flatMap((fileName) =>
      fileName === undefined ? customSourcePrompt : Prompt.succeed(fileName),
    ),
  );

export const customSourcePrompt = Prompt.String({
  message: "Instructions file name (relative to project root)",
  validate: (raw) => {
    const fileName = raw.trim();
    if (!fileName) return Effect.fail("Enter a file name, such as docs/AGENTS.md.");
    return /^([/\\]|[A-Za-z]:)/.test(fileName)
      ? Effect.fail("Enter a path relative to the project root.")
      : Effect.succeed(fileName);
  },
});

const toInteractionFailure = (error: AskFailure | QuestionCancelled) =>
  error._tag === "QuestionCancelled"
    ? new WorkspaceInitializationCancelled({ message: error.message })
    : configurationRefused(
        askFailureFields(error, {
          configuration: "Workspace interaction configuration could not be read.",
          output: "The workspace setup interaction could not be displayed.",
        }),
      );

export const WorkspaceInitializationInteractionLive = Layer.effect(
  WorkspaceInitializationInteraction,
  Effect.gen(function* () {
    const screen = yield* Output;

    return {
      selectAgents: (facts) =>
        Effect.gen(function* () {
          const { rows } = yield* screen.facts;
          yield* writeNote(screen, headlineDoc("dim", multiSelectHelp(screen.promptTheme)));
          return yield* ask(screen, selectAgentsPrompt(facts, rows), {
            message: selectAgentsMessage,
          });
        }).pipe(Effect.mapError(toInteractionFailure)),
      confirmInstructionSync: (options) =>
        ask(screen, instructionSyncPrompt(options), {
          message: confirmInstructionSyncMessage,
        }).pipe(Effect.mapError(toInteractionFailure)),
      selectInstructionSource: ({ defaultFileName, choices }) =>
        Effect.flatMap(screen.facts, ({ rows }) =>
          ask(screen, instructionSourcePrompt(defaultFileName, choices, rows), {
            message: selectInstructionSourceMessage,
          }),
        ).pipe(Effect.mapError(toInteractionFailure)),
      confirmSetupPlan: (target) =>
        Effect.gen(function* () {
          const notice = initTelemetryNotice(yield* initTelemetryMode);
          yield* writeNote(screen, headlineDoc("dim", notice));
          if (target === 0)
            yield* writeNote(
              screen,
              headlineDoc("warn", "No agents selected. AXM will skip agent-specific locations."),
            );
          return yield* ask(screen, initPlanPrompt(target), {
            message: confirmSetupPlanMessage(target),
          });
        }).pipe(Effect.mapError(toInteractionFailure)),
      presentAgentScan: (scan) =>
        writeNote(screen, initAgentScanDoc(scan)).pipe(
          Effect.mapError((cause) =>
            configurationRefused({
              category: "internal",
              detail: "The agent scan could not be displayed.",
              cause,
            }),
          ),
        ),
      presentSetupPlan: (rows) =>
        writeNote(screen, initPlanDoc(rows)).pipe(
          Effect.mapError((cause) =>
            configurationRefused({
              category: "internal",
              detail: "The initialization plan could not be displayed.",
              cause,
            }),
          ),
        ),
    } satisfies WorkspaceInitializationInteractionService;
  }),
);
