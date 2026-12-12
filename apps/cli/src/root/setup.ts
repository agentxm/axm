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

import { processOutcome, withArgvTracking } from "../cli-runtime/index.js";

import type { TelemetryMode } from "../telemetry/index.js";
import { setupTelemetryMode, setupTelemetryNotice } from "./setup/telemetry-notice.js";
import { ExitCode } from "../app-error/index.js";
import { type WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import * as Effect from "effect/Effect";
import { identity } from "effect/Function";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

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
import { setupApprovalRequiredDoc, setupResultDoc, setupTitleDoc } from "./setup/view.js";
import { AXM_SKILL_VERSION } from "../__generated__/bundled-axm-skill.js";
import { ProjectionOutputPosture } from "@agentxm/workspace-kernel/projection";
import { installBundledAxmSkill } from "@agentxm/extension-kinds/skills";

/**
 * Setup applies a documented unattended candidate when explicitly asked to,
 * and it assesses that same candidate under `--preview` without asking.
 */
const setupCapabilities = {
  preview: true,
  preapproval: {
    purpose: "applying unattended setup defaults with an explicit scope and agents",
  },
  trust: [],
  inputs: "explicit-or-documented-defaults",
  effect: "workspace",
} satisfies CommandCapabilities;

const SetupDocumentFields = {
  result: SetupOutcomeSchema,
} satisfies Schema.Struct.Fields;
export const SetupDocumentSchema = Schema.Struct(SetupDocumentFields);

const setupCandidateArguments = (args: {
  readonly scope: WorkspaceScope;
  readonly agentIds: ReadonlyArray<string>;
  readonly instructions: HandleSetupArgs["instructions"];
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

const setupSuggestions = (args: {
  readonly status: SetupOutcome["status"];
  readonly blocked: boolean;
  readonly instructions: SetupOutcome["instructions"];
  readonly requestedInstructions: HandleSetupArgs["instructions"];
  readonly replaceUnrecorded: boolean;
  readonly agentCount: number;
  readonly agentIds: ReadonlyArray<string>;
  readonly scope: WorkspaceScope;
  readonly telemetryMode: TelemetryMode;
  /** This run settled the instruction choice of a workspace that already existed. */
  readonly completed: boolean;
  /** The workspace exists and has never settled its instruction choice. */
  readonly instructionChoiceOpen: boolean;
}): ReadonlyArray<FailureSuggestedAction> => {
  const arguments_ = setupCandidateArguments({
    scope: args.scope,
    agentIds: args.agentIds,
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
  if (args.status === "preview" && args.agentCount === 0) {
    return [
      {
        description: "Choose coding agents",
        invocation: { command: ["setup"], arguments: arguments_ },
      },
    ];
  }
  if (args.status === "preview") {
    return [
      {
        description: "Apply setup",
        invocation: {
          command: ["setup"],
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

  const suggestions: Array<FailureSuggestedAction> = [
    {
      description: "Inspect configured agents",
      invocation: { command: ["agents", "list"], arguments: [] },
    },
    {
      description: "Preview workspace reconciliation",
      invocation: { command: ["sync"], arguments: [recoverySwitch("--preview", true)] },
    },
    {
      description: "Lint workspace state",
      invocation: { command: ["lint"], arguments: [] },
    },
    {
      description: "List installed extensions",
      invocation: { command: ["list"], arguments: [] },
    },
  ];

  if (args.status === "already-initialized") {
    suggestions.splice(1, 0, {
      description: "Manage coding-agent membership",
      cmd: "axm agents --help",
    });
  }

  if (args.completed) {
    suggestions.unshift({
      description: "Bring installed Rules and Knowledge into the instruction files",
      invocation: { command: ["sync"], arguments: [] },
    });
  }

  if (args.instructionChoiceOpen) {
    suggestions.unshift({
      description:
        "Instruction files are not set up, so agents do not see installed Rules or Knowledge; settle that choice",
      invocation: {
        command: ["setup"],
        arguments: [
          recoverySwitch("--preview", true),
          recoverySwitch("--non-interactive", true),
          ...arguments_,
        ],
      },
    });
  }

  if (args.agentCount === 0) {
    suggestions.unshift({
      description: "Detect and configure active coding agents",
      invocation: { command: ["agents", "add"], arguments: [recoverySwitch("--detected", true)] },
    });
  } else if (args.scope === "project") {
    suggestions.push({ description: "Discover recommended extensions", cmd: "axm discover" });
  }

  if (args.scope === "project") {
    suggestions.push({
      description:
        "Validate commits and keep extensions in sync after branch changes (project Git hooks)",
      cmd: "axm help git-hooks",
    });
  }

  suggestions.push({
    description: setupTelemetryNotice(args.telemetryMode),
  });

  return suggestions;
};

export interface HandleSetupArgs {
  readonly scope: WorkspaceScope;
  readonly instructions?: false | { readonly fileName: string };
  readonly agents?: ReadonlyArray<string>;
  readonly yes?: boolean;
  readonly preview?: boolean;
  readonly scopeExplicit?: boolean;
}

export const handleSetup = Effect.fn("Setup.handle")(function* (args: HandleSetupArgs) {
  return yield* withLiveOperation(
    { name: "Set up AXM", mode: args.preview === true ? "preview" : "apply" },
    Effect.gen(function* () {
      const screen = yield* Output;
      const path = yield* Path.Path;
      const executionDirectory = yield* ExecutionDirectory;
      const verbosity = yield* Verbosity;
      const json = yield* jsonFlag;
      const machineOutput = Option.getOrElse(json, () => false);
      const nonInteractive = !(yield* canPrompt(screen));
      const telemetryMode = yield* setupTelemetryMode;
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
        const suggestions = [
          {
            description: "Preview the setup candidate",
            invocation: {
              command: ["setup"],
              arguments: [
                recoverySwitch("--preview", true),
                recoverySwitch("--non-interactive", true),
                ...setupCandidateArguments({
                  scope: args.scope,
                  agentIds: args.agents ?? [],
                  instructions: args.instructions,
                  replaceUnrecorded: (yield* ProjectionOutputPosture).replaceUnrecorded === true,
                }),
              ],
            },
          },
        ];
        yield* emitResult(
          { result: prepared.outcome },
          SetupDocumentSchema,
          () => [...setupApprovalRequiredDoc(), ...suggestionsDoc(suggestions)],
          {
            suggestions,
            completion: {
              mode: args.preview === true ? "preview" : "apply",
              outcome: "blocked",
              exitCode: ExitCode.Usage,
            },
            promotedResultFields: ["outcome"],
          },
        );
        return processOutcome(ExitCode.Usage);
      }

      // A scope that is already set up changes nothing, so its verdict stands
      // alone; a first setup opens its record with the title line, ahead of the
      // questions it asks.
      if (!prepared.settingsExist && !machineOutput && verbosity.level !== "quiet") {
        yield* writeNote(
          screen,
          setupTitleDoc({
            preview: args.preview === true,
            where: formatDisplayPath(path, path.dirname(prepared.settingsPath)),
            scope: args.scope,
          }),
        );
      }

      if (args.preview === true && !machineOutput && verbosity.level !== "quiet") {
        yield* writeNote(screen, [
          textFormat.paragraph({ text: setupTelemetryNotice(telemetryMode) }),
        ]);
      }

      // The bundled AXM skill is a lifecycle installation, not a configuration
      // decision, so the application supplies it; setup applies it inside the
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
      const scopedRoutes = Option.match(yield* Effect.serviceOption(ScopedRoutes), {
        onNone: (): ReadonlySet<string> => new Set(),
        onSome: ({ routes }) => routes,
      });
      const suggestions = [
        ...suggestionsForScope(
          setupSuggestions({
            status: result.status,
            blocked: result.blockedCount > 0,
            instructions: result.instructions,
            requestedInstructions: args.instructions,
            replaceUnrecorded: (yield* ProjectionOutputPosture).replaceUnrecorded === true,
            agentCount: result.agents.length,
            agentIds: result.agents.map((agent) => agent.id),
            scope: transition.location.scope,
            telemetryMode,
            completed: transition.completed,
            instructionChoiceOpen:
              result.status === "already-initialized" &&
              transition.location.scope === "project" &&
              result.instructions === undefined,
          }),
          transition.location.scope,
          scopedRoutes,
        ),
      ];

      const migratedAliases = result.steps
        .filter((step) => step.label === "Instruction files")
        .flatMap((step) => step.artifact?.targets ?? [])
        .filter(
          (target) => target.change === "updated" && target.path !== result.instructions?.fileName,
        );
      const migrationSuggestions =
        result.status === "initialized"
          ? migratedAliases.map((target) => ({
              description: `If ${target.path} is tracked, stop tracking the generated alias; setup leaves the Git index unchanged`,
              cmd: `git rm --cached -- '${target.path.replaceAll("'", "'\\''")}'`,
            }))
          : [];
      suggestions.push(...migrationSuggestions);
      const completion = {
        mode: args.preview === true ? "preview" : "apply",
        outcome: result.outcome,
        exitCode: result.outcome === "failed" ? ExitCode.Issues : ExitCode.Success,
      } satisfies import("../cli-runtime/result-completion.js").ResultCompletion;
      yield* emitResult(
        { result },
        SetupDocumentSchema,
        () =>
          setupResultDoc(result, {
            verbosity: verbosity.level,
            suggestions,
            displayDirectory: (directory) => formatDisplayPath(path, directory),
          }),
        { suggestions, completion, promotedResultFields: ["outcome"] },
      );
      return processOutcome(completion.exitCode);
    }),
  );
});

const setupConfig = {
  scope: Flag.Literals("scope", ["project", "user"] as const).pipe(
    Param.withDescription("Configuration scope; required when applying unattended setup defaults"),
    Flag.optional,
  ),
  agent: agentFlag.pipe(
    Param.withDescription("Configure these coding agents instead of auto-detection"),
  ),
  instructions: Flag.String("instructions").pipe(
    Param.withDescription(
      "Project instruction source filename, or off to leave instruction files alone",
    ),
    Flag.optional,
  ),
  yes: preapprovalCapabilityFlag(setupCapabilities),
  preview: previewCapabilityFlag(),
  replaceUnrecorded: replaceUnrecordedFlag,
} as const;

export const setupCommand = Command.make(
  "setup",
  setupConfig,
  ({ scope, agent, instructions, yes, preview, replaceUnrecorded }) => {
    const resolvedScope = Option.getOrElse(scope, () => "project" as const);
    return handleSetup({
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
  withArgvTracking(setupConfig),
  withCommandCapabilities(setupCapabilities),
  Command.withDescription("Set up AXM in the current project"),
  Command.withExamples([
    { command: "axm setup", description: "Preview, confirm, and initialize project setup" },
    {
      command: "axm setup --preview --scope project --json --non-interactive",
      description: "Preview the exact unattended setup candidate without writing",
    },
    {
      command: "axm setup --scope user",
      description: "Initialize the user workspace in ~/.axm/workspace/",
    },
    {
      command: "axm setup --agent claude-code --agent cursor",
      description: "Initialize with specific agents",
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
