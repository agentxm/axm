import * as textFormat from "./screen/paint-text.js";
import {
  ask,
  writeNote,
  writeGap,
  count,
  list,
  headlineDoc,
  detailDoc,
  writeMultiSelectHelp,
  multiSelectOptions,
  Output,
  askFailureFields,
  type AskFailure,
  type QuestionCancelled,
} from "./screen/index.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Verbosity } from "./cli-flags/index.js";
import * as Layer from "effect/Layer";
import { Prompt } from "effect/cli";

import {
  WorkspaceInitializationCancelled,
  configurationRefused,
  WorkspaceInitializationInteraction,
  type WorkspaceInitializationInteractionService,
} from "@agentxm/workspace-features/configuration";
import { initTelemetryMode, initTelemetryNotice } from "./root/init/telemetry-notice.js";
import { PendingInstall, type InstallReview } from "./root/shared/install-review.js";
import { agentDisplayName } from "./operation-view.js";
import { initAgentScanDoc, initPlanDoc, workspaceChangesDoc } from "./root/init/view.js";

const selectAgentsMessage = "Select agents";
const selectInstructionSourceMessage = "Project instructions";
type PlanTarget = Parameters<WorkspaceInitializationInteractionService["confirmSetupPlan"]>[0];

const confirmSetupPlanMessage = (target: PlanTarget, pending?: InstallReview) =>
  pending && target !== "instructions"
    ? `Set up ${pending.scope === "project" ? "project" : "user workspace"} and install ${pending.subject}?`
    : target === "instructions"
      ? "Complete instruction settings?"
      : target === 0
        ? "Initialize without agents?"
        : `Initialize workspace for ${count(target, "agent")}?`;

/** Which agents the scan found, and which of them a person already chose. */
type AgentFacts = Parameters<WorkspaceInitializationInteractionService["selectAgents"]>[0];

export const selectAgentsPrompt = (facts: AgentFacts, rows: number, pending?: InstallReview) => {
  const compatible = pending?.skillAgents;
  const agents = facts.allAgents.filter(({ id }) => !compatible || compatible.has(id));
  const initial = new Set([...facts.configuredIds, ...facts.suggestedIds]);
  return Prompt.MultiSelect({
    ...multiSelectOptions(
      selectAgentsMessage,
      count(agents.length, compatible ? "compatible agent" : "agent"),
      rows,
    ),
    min: compatible ? 1 : 0,
    choices: agents.map((agent) => ({
      title: agent.name,
      value: agent.id,
      description: [
        ...(facts.configuredIds.includes(agent.id) ? ["configured"] : []),
        ...(facts.projectDetectedIds.includes(agent.id) ? ["detected in project"] : []),
        ...(!facts.projectDetectedIds.includes(agent.id) && facts.userDetectedIds.includes(agent.id)
          ? ["on this computer"]
          : []),
        ...(agent.skills === undefined ? ["skills unsupported"] : []),
      ].join(", "),
      selected: initial.has(agent.id),
    })),
  });
};

export const initPlanPrompt = (target: PlanTarget, pending?: InstallReview) =>
  Prompt.Confirm({ message: confirmSetupPlanMessage(target, pending), initial: target !== 0 });

export const instructionSourcePrompt = (
  {
    enabled,
    defaultFileName,
    choices,
  }: Parameters<WorkspaceInitializationInteractionService["selectInstructionSource"]>[0],
  rows: number,
) => {
  const unmanaged = { title: "Leave instructions unmanaged", value: false } as const;
  if (choices.length === 0)
    return Prompt.Select<string | false>({
      message: "AXM could not read the project instructions.",
      choices: [{ title: "Stop and show the error", value: defaultFileName }, unmanaged],
    });
  const sources = choices
    .filter(({ exists, fileName }) => exists || fileName === defaultFileName)
    .map(({ fileName, exists, lines }) => ({
      title: `${fileName}${enabled && fileName === defaultFileName ? " (recommended)" : ""}`,
      description: exists ? count(lines, "line") : "New shared file",
      value: fileName,
    }));
  return Prompt.Select<string | false | undefined>({
    message: selectInstructionSourceMessage,
    maxPerPage: Math.max(1, rows - 3),
    choices: [
      ...(enabled ? sources : [unmanaged, ...sources]),
      { title: "Choose another file", value: undefined },
      ...(enabled ? [unmanaged] : []),
    ],
  }).pipe(
    Prompt.flatMap((fileName) =>
      fileName === undefined ? customSourcePrompt : Prompt.succeed(fileName),
    ),
  );
};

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
          const pending = yield* PendingInstall;
          yield* writeMultiSelectHelp(screen);
          return yield* ask(screen, selectAgentsPrompt(facts, rows, pending), {
            message: selectAgentsMessage,
          });
        }).pipe(Effect.mapError(toInteractionFailure)),
      selectInstructionSource: (options) =>
        Effect.flatMap(screen.facts, ({ rows }) =>
          ask(screen, instructionSourcePrompt(options, rows), {
            message: selectInstructionSourceMessage,
          }),
        ).pipe(Effect.mapError(toInteractionFailure)),
      confirmSetupPlan: (target) =>
        Effect.gen(function* () {
          const pending = yield* PendingInstall;
          const mode = yield* initTelemetryMode;
          const notice =
            pending && mode === "off" ? "Telemetry is off." : initTelemetryNotice(mode);
          if (!pending) yield* writeGap(screen);
          yield* writeNote(screen, detailDoc(notice));
          if (target === 0)
            yield* writeNote(
              screen,
              headlineDoc("warn", "No agents selected. AXM will skip agent-specific locations."),
            );
          yield* writeGap(screen);
          return yield* ask(screen, initPlanPrompt(target, pending), {
            message: confirmSetupPlanMessage(target, pending),
          }).pipe(Effect.tap(() => writeGap(screen)));
        }).pipe(Effect.mapError(toInteractionFailure)),
      presentAgentScan: (scan) =>
        Effect.gen(function* () {
          const pending = yield* PendingInstall;
          const compatible = pending?.skillAgents;
          if (!compatible) return yield* writeNote(screen, initAgentScanDoc(scan));
          const detected = [...scan.project, ...scan.workstationOnly];
          const unavailable = [...detected, ...scan.retiredAgents.map(({ id }) => id)].filter(
            (id) => !compatible.has(id),
          );
          const project = scan.project.filter((id) => compatible.has(id));
          const others = scan.workstationOnly.filter((id) => compatible.has(id));
          const detectedNames = (ids: ReadonlyArray<string>) =>
            ids.length > 5 ? count(ids.length, "agent") : list(ids.map(agentDisplayName));
          yield* writeNote(screen, [
            ...(project.length
              ? detailDoc(`Detected ${detectedNames(project)} in this project`)
              : []),
            ...(others.length
              ? detailDoc(`Detected ${detectedNames(others)} on this computer`)
              : []),
            ...(!project.length && !others.length
              ? detailDoc("No compatible agents detected. Choose from the supported agents below.")
              : []),
            ...(unavailable.length === 0
              ? []
              : detailDoc(
                  `${list(unavailable.map(agentDisplayName))} unavailable for ${pending.scope} skills`,
                )),
          ]);
        }).pipe(
          Effect.mapError((cause) =>
            configurationRefused({
              category: "internal",
              detail: "The agent scan could not be displayed.",
              cause,
            }),
          ),
        ),
      presentSetupPlan: (rows, settings, willConfirm) =>
        Effect.gen(function* () {
          const pending = yield* PendingInstall;
          const verbosity = yield* Effect.serviceOption(Verbosity);
          const verbose = Option.exists(verbosity, (v) => v.isAtLeast("verbose"));
          const plan = willConfirm ? workspaceChangesDoc(rows, verbose) : initPlanDoc(rows);
          const content = pending
            ? [
                ...(yield* pending.preview(settings)),
                textFormat.blank,
                ...plan,
                ...detailDoc("Workspace setup will remain if installation fails."),
              ]
            : plan;
          yield* writeGap(screen).pipe(
            Effect.andThen(writeNote(screen, content)),
            Effect.mapError((cause) =>
              configurationRefused({
                category: "internal",
                detail: "The initialization plan could not be displayed.",
                cause,
              }),
            ),
          );
        }),
    } satisfies WorkspaceInitializationInteractionService;
  }),
);
