import * as textFormat from "../screen/paint-text.js";
import { Param, Command, Flag } from "effect/cli";
import { canPrompt, writeNote, emitResult, Output, suggestionsDoc } from "../screen/index.js";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { withLiveOperation } from "../operation-lifecycle.js";
import {
  recoveryOption,
  recoverySwitch,
  publicRecoveryValue,
  type CommandInvocationArgument,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";

import {
  SetupOutcomeSchema,
  SetupWorkspace,
  type SetupOutcome,
} from "@agentxm/workspace-features/configuration";
import { agentFlag, jsonFlag, replaceUnrecordedFlag, Verbosity } from "../cli-flags/index.js";

import { withArgvTracking } from "../cli-runtime/index.js";

import { initTelemetryMode, initTelemetryNotice } from "./init/telemetry-notice.js";
import { ExitCode } from "../app-error/index.js";
import { type WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import * as Effect from "effect/Effect";
import { identity } from "effect/Function";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Struct from "effect/Struct";
import { projectResultSchema } from "../cli-runtime/json-envelope.js";

import { toAppError } from "../app-error/conversions.js";
import { coerceConfigurationFailure } from "../feature-errors.js";
import { LearnMore, formatLearnMore } from "../formatter.js";
import { ExecutionDirectory } from "../execution-directory.js";
import { setupWorkspaceLayer, withProjectionOutputPosture, withRuntime } from "../runtime.js";
import { formatDisplayPath } from "./shared/display-path.js";
import { ScopedRoutes, suggestionsForScope } from "./shared/scoped-command.js";
import {
  preapprovalCapabilityFlag,
  previewCapabilityFlag,
  withCommandCapabilities,
  type CommandCapabilities,
} from "./shared/command-capabilities.js";
import { initApprovalRequiredDoc, initResultDoc, initTitleDoc } from "./init/view.js";
import { AXM_SKILL_VERSION } from "../__generated__/bundled-axm-skill.js";
import { ProjectionOutputPosture } from "@agentxm/workspace-kernel/projection";
import { installBundledAxmSkill } from "@agentxm/extension-kinds/skills";

/**
 * Initialization applies a documented unattended candidate when explicitly asked to,
 * and it assesses that same candidate under `--preview` without asking.
 */
const initCapabilities = {
  preview: true,
  preapproval: {
    purpose: "initializing a workspace with explicit scope and agents",
  },
  trust: [],
  inputs: "explicit-or-documented-defaults",
  effect: "workspace",
} satisfies CommandCapabilities;

export const InitPayloadSchema = projectResultSchema(SetupOutcomeSchema, Struct.omit(["outcome"]));

const initCandidateArguments = (args: {
  readonly scope: WorkspaceScope;
  readonly agentIds: ReadonlyArray<string>;
  readonly instructions: HandleInitArgs["instructions"];
  readonly replaceUnrecorded: boolean;
}): ReadonlyArray<CommandInvocationArgument> => {
  const source = args.instructions === false ? "off" : (args.instructions?.fileName ?? "AGENTS.md");
  const operand =
    args.instructions !== false && (source === "off" || source.startsWith("-"))
      ? `./${source}`
      : source;
  return [
    recoveryOption("--scope", publicRecoveryValue(args.scope)),
    ...args.agentIds.map((id) => recoveryOption("--agent", publicRecoveryValue(id))),
    ...(args.scope === "project"
      ? [recoveryOption("--instructions", publicRecoveryValue(operand))]
      : []),
    recoverySwitch("--replace-unrecorded", args.replaceUnrecorded),
  ];
};

const initSuggestions = (args: {
  readonly status: SetupOutcome["status"];
  readonly blocked: boolean;
  readonly instructions: SetupOutcome["instructions"];
  readonly requestedInstructions: HandleInitArgs["instructions"];
  readonly replaceUnrecorded: boolean;
  readonly hasDetectedAgents: boolean;
  readonly agentIds: ReadonlyArray<string>;
  readonly scope: WorkspaceScope;
  /** Only the instruction decision is open in an existing workspace. */
  readonly settingsExist: boolean;
  /** The workspace exists and has never settled its instruction choice. */
  readonly instructionChoiceOpen: boolean;
}): ReadonlyArray<FailureSuggestedAction> => {
  const arguments_ = initCandidateArguments({
    scope: args.scope,
    agentIds: args.settingsExist ? [] : args.agentIds,
    instructions:
      args.instructions === undefined
        ? args.requestedInstructions
        : args.instructions.enabled === false
          ? false
          : { fileName: args.instructions.fileName ?? "AGENTS.md" },
    replaceUnrecorded: args.replaceUnrecorded,
  });
  if (args.status === "preview" && args.blocked)
    return [{ description: "Resolve the blocked targets and preview again" }];
  if (args.status === "preview" && !args.settingsExist && args.agentIds.length === 0) {
    return [
      {
        description: "Choose coding agents",
        invocation: { command: ["init"], arguments: arguments_ },
      },
    ];
  }
  if (args.status === "preview") {
    return [
      {
        description: args.settingsExist ? "Complete instruction settings" : "Initialize workspace",
        invocation: {
          command: ["init"],
          arguments: [
            recoverySwitch("--yes", true),
            recoverySwitch("--non-interactive", true),
            ...arguments_,
          ],
        },
      },
    ];
  }

  if (args.status === "cancelled") return [];

  if (args.instructionChoiceOpen)
    return [
      {
        description: "Preview instruction settings for installed Rules and Knowledge",
        invocation: {
          command: ["init"],
          arguments: [
            recoverySwitch("--preview", true),
            recoverySwitch("--non-interactive", true),
            ...arguments_,
          ],
        },
      },
    ];
  if (args.agentIds.length === 0)
    return args.hasDetectedAgents
      ? [
          {
            description: "Preview adding detected agents",
            invocation: {
              command: ["agents", "add"],
              arguments: [recoverySwitch("--detected", true), recoverySwitch("--preview", true)],
            },
          },
        ]
      : [
          {
            description: "Find an agent ID to add",
            invocation: {
              command: ["agents", "list"],
              arguments: [recoverySwitch("--available", true)],
            },
          },
        ];
  if (args.status === "initialized" && args.settingsExist && args.instructions?.enabled)
    return [
      {
        description: "Bring installed Rules and Knowledge into the instruction files",
        invocation: { command: ["sync"], arguments: [] },
      },
    ];
  return args.status === "initialized" && !args.settingsExist && args.scope === "project"
    ? [{ description: "Discover recommended extensions", cmd: "axm discover" }]
    : [];
};

export interface HandleInitArgs {
  readonly scope: WorkspaceScope;
  readonly instructions?: false | { readonly fileName: string };
  readonly agents?: ReadonlyArray<string>;
  readonly yes?: boolean;
  readonly preview?: boolean;
  readonly scopeExplicit?: boolean;
}

export const handleInit = Effect.fn("Init.handle")(function* (args: HandleInitArgs) {
  return yield* withLiveOperation(
    { name: "Initialize workspace", mode: args.preview === true ? "preview" : "apply" },
    Effect.gen(function* () {
      const screen = yield* Output;
      const path = yield* Path.Path;
      const executionDirectory = yield* ExecutionDirectory;
      const verbosity = yield* Verbosity;
      const json = yield* jsonFlag;
      const machineOutput = Option.getOrElse(json, () => false);
      const nonInteractive = !(yield* canPrompt(screen));
      const telemetryMode = yield* initTelemetryMode;
      const telemetryEnabled = telemetryMode !== "off";

      const prepared = yield* SetupWorkspace.prepare({
        scope: args.scope,
        ...(args.scopeExplicit === undefined ? {} : { scopeExplicit: args.scopeExplicit }),
        ...(args.agents === undefined ? {} : { agents: args.agents }),
        ...(args.instructions === undefined ? {} : { instructions: args.instructions }),
        ...(args.yes === undefined ? {} : { yes: args.yes }),
        ...(args.preview === undefined ? {} : { preview: args.preview }),
        nonInteractive,
        projectRoot: executionDirectory.path,
        telemetryEnabled,
      }).pipe(Effect.mapError(coerceConfigurationFailure));

      if (prepared._tag === "ApprovalRequired") {
        const missing = [
          ...(args.scopeExplicit === true ? [] : ["--scope"]),
          ...(args.agents?.length ? [] : ["--agent"]),
          ...(args.yes === true ? [] : ["--yes"]),
        ];
        const suggestions = [
          {
            description: "Preview workspace initialization",
            invocation: {
              command: ["init"],
              arguments: [
                recoverySwitch("--preview", true),
                recoverySwitch("--non-interactive", true),
                ...initCandidateArguments({
                  scope: args.scope,
                  agentIds: args.agents ?? [],
                  instructions: args.instructions,
                  replaceUnrecorded: (yield* ProjectionOutputPosture).replaceUnrecorded === true,
                }),
              ],
            },
          },
        ];
        return yield* emitResult(
          prepared.outcome,
          InitPayloadSchema,
          () => [...initApprovalRequiredDoc(missing), ...suggestionsDoc(suggestions)],
          {
            suggestions,
            completion: {
              mode: args.preview === true ? "preview" : "apply",
              outcome: "blocked",
              exitCode: ExitCode.Usage,
            },
          },
        );
      }

      // A scope that is already set up changes nothing, so its verdict stands
      // alone; initialization opens its record with the title line, ahead of the
      // questions it asks.
      if (!prepared.settingsExist && !machineOutput && verbosity.level !== "quiet") {
        yield* writeNote(
          screen,
          initTitleDoc({
            preview: args.preview === true,
            where: formatDisplayPath(path, path.dirname(prepared.settingsPath)),
            scope: args.scope,
          }),
        );
      }

      if (
        (args.preview === true || (args.yes === true && !prepared.settingsExist)) &&
        !machineOutput &&
        verbosity.level !== "quiet"
      ) {
        yield* writeNote(screen, [
          textFormat.paragraph({ text: initTelemetryNotice(telemetryMode) }),
        ]);
      }

      // The bundled AXM skill is a lifecycle installation, not a configuration
      // decision, so the application supplies it. AXM applies it inside the
      // initialization closure so a skill that cannot be installed leaves no
      // half-initialized workspace behind.
      const { result, transition } = yield* Effect.gen(function* () {
        const transition = yield* SetupWorkspace.previewOrApply(prepared, {
          bundledSkill: installBundledAxmSkill.pipe(Effect.mapError(toAppError)),
        });
        const result = yield* SetupWorkspace.report({
          candidate: prepared,
          transition,
          bundledSkill: { installed: transition.initialized, version: AXM_SKILL_VERSION },
        });
        return { result, transition };
      }).pipe(
        // Preview and its report read the same workspace. Apply owns its lock and verifies after writing.
        prepared.request.preview === true ? workspaceQuery : identity,
        Effect.provide(
          setupWorkspaceLayer({ scope: args.scope, projectRoot: executionDirectory.path }),
        ),
        Effect.mapError(coerceConfigurationFailure),
      );

      // Follow-up commands address the scope that was set up, where their route
      // takes one; the running command tree says which routes do.
      const scopedRoutes = yield* ScopedRoutes;
      const followUp = suggestionsForScope(
        initSuggestions({
          status: result.status,
          blocked: result.blockedCount > 0,
          instructions: result.instructions,
          requestedInstructions: args.instructions,
          replaceUnrecorded: (yield* ProjectionOutputPosture).replaceUnrecorded === true,
          hasDetectedAgents:
            result.agentCandidates?.some(
              (agent) => agent.state !== "retired" && (agent.projectDetected || agent.userDetected),
            ) === true,
          agentIds: result.agents.map((agent) => agent.id),
          scope: transition.location.scope,
          settingsExist: prepared.settingsExist,
          instructionChoiceOpen:
            result.status === "already-initialized" &&
            transition.location.scope === "project" &&
            result.instructions === undefined,
        }),
        transition.location.scope,
        scopedRoutes,
      );

      const migratedAliases = result.steps
        .filter((step) => step.label === "Instruction files")
        .flatMap((step) => step.artifact?.targets ?? [])
        .filter(
          (target) => target.change === "updated" && target.path !== result.instructions?.fileName,
        );
      const migrationSuggestions =
        result.status === "initialized"
          ? migratedAliases.map((target) => ({
              description: `If ${target.path} is tracked, stop tracking the generated alias; AXM leaves the Git index unchanged`,
              cmd: `git rm --cached -- '${target.path.replaceAll("'", "'\\''")}'`,
            }))
          : [];
      const suggestions =
        migrationSuggestions.length === 0
          ? followUp
          : [...migrationSuggestions, ...(transition.completed ? followUp : [])];
      const completion = {
        mode: args.preview === true ? "preview" : "apply",
        outcome: result.outcome,
        exitCode: result.outcome === "failed" ? ExitCode.Issues : ExitCode.Success,
      } satisfies import("../cli-runtime/result-completion.js").ResultCompletion;
      return yield* emitResult(
        result,
        InitPayloadSchema,
        () =>
          initResultDoc(result, {
            settingsExist: prepared.settingsExist,
            verbosity: verbosity.level,
            suggestions,
            displayDirectory: (directory) => formatDisplayPath(path, directory),
          }),
        { suggestions, completion },
      );
    }),
  );
});

const initConfig = {
  scope: Flag.Literals("scope", ["project", "user"] as const).pipe(
    Param.withDescription("Workspace scope, required when initializing a new workspace unattended"),
    Flag.optional,
  ),
  agent: agentFlag.pipe(Param.withDescription("Select coding agents for a new workspace")),
  instructions: Flag.String("instructions").pipe(
    Param.withDescription(
      "Project instruction source filename, or off to leave instruction files alone",
    ),
    Flag.optional,
  ),
  yes: preapprovalCapabilityFlag(initCapabilities),
  preview: previewCapabilityFlag(),
  replaceUnrecorded: replaceUnrecordedFlag,
} as const;

export const initCommand = Command.make(
  "init",
  initConfig,
  ({ scope, agent, instructions, yes, preview, replaceUnrecorded }) => {
    const resolvedScope = Option.getOrElse(scope, () => "project" as const);
    return handleInit({
      scope: resolvedScope,
      scopeExplicit: Option.isSome(scope),
      ...(Option.isSome(instructions)
        ? { instructions: instructions.value === "off" ? false : { fileName: instructions.value } }
        : {}),
      yes,
      preview,
      ...(agent.length > 0 ? { agents: agent } : {}),
    }).pipe(withProjectionOutputPosture({ replaceUnrecorded }), withRuntime());
  },
).pipe(
  withArgvTracking(initConfig),
  withCommandCapabilities(initCapabilities),
  Command.withDescription("Initialize a project or user workspace"),
  Command.withExamples([
    { command: "axm init", description: "Review and initialize the current project" },
    {
      command: "axm init --preview --scope project --json --non-interactive",
      description: "Preview workspace initialization without writing",
    },
    {
      command: "axm init --scope user",
      description: "Initialize the user workspace in ~/.axm/workspace/",
    },
    {
      command: "axm init --agent cursor --agent grok-cli",
      description: "Select both Grok Build Desktop (formerly Cursor) and CLI",
    },
  ]),
  Command.annotate(
    LearnMore,
    formatLearnMore([
      ["axm help getting-started", "How to set up and configure AXM"],
      ["axm help basic-usage", "How to use AXM"],
    ]),
  ),
);
