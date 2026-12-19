import { installBundledAxmSkill } from "@agentxm/extension-kinds/skills";
import { toAppError } from "../../app-error/conversions.js";
import { canPrompt, writeNote, Output, headingDoc, headlineDoc, list } from "../../screen/index.js";
/**
 * What a command that can establish a workspace does when its scope has no
 * settings yet.
 *
 * Where a person can answer, first use is setup: the same questions, plan, and
 * approval `axm init` raises, applied before the command's own work. Where
 * nobody can answer, or under a preview, it is the minimal state the command
 * needs — the agents it was given or the project names — and the instruction
 * choice stays open for setup to settle later.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  ConfigurableAgentIdSchema,
  type ConfigurableAgentId,
} from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { AbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";
import {
  SetupWorkspace,
  WorkspaceInitializationCancelled,
  WorkspaceInitializationInteraction,
  undetectedAgentOffer,
} from "@agentxm/workspace-features/configuration";
import {
  detectAgentScopeResults,
  type AgentScopeDetection,
} from "@agentxm/workspace-kernel/agent-adapters";
import { resolveUserWorkspaceRoot } from "@agentxm/workspace-kernel/workspace-state";

import { makeAppError } from "../../app-error/index.js";
import type { ExpectedCliError } from "../../cli-runtime/index.js";
import { ExecutionDirectory } from "../../execution-directory.js";
import { coerceConfigurationFailure } from "../../feature-errors.js";
import { setupWorkspaceLayer, withWorkspace } from "../../runtime.js";

import { agentDisplayName } from "../../operation-view.js";
import { projectDirectoryName } from "../../project-name.js";
import { initTitleDoc } from "../init/view.js";
import { PendingInstall } from "./install-review.js";
import { formatDisplayPath } from "./display-path.js";

const NO_AGENTS_DETECTED = "No coding agents were detected for this workspace";

/**
 * The refusal a first install ends with when it has no agents and cannot ask.
 * A request that also left its selection open names both flags at once, so an
 * unattended caller is not refused a second time for the selection.
 */
export const undetectedAgentsRefusal = (selectionOpen = false) =>
  makeAppError({
    code: "usage",
    detail: NO_AGENTS_DETECTED,
    recover: selectionOpen
      ? "Retry with --agent <agent-id>, for example --agent claude-code, and name what to install with a selector flag or --all"
      : "Retry with --agent <agent-id>, for example --agent claude-code",
  });

/** Whether this invocation can open the question a first install asks about agents. */
export const canAskUndetectedAgents = Effect.gen(function* () {
  const screen = yield* Effect.serviceOption(Output);
  const interaction = yield* Effect.serviceOption(WorkspaceInitializationInteraction);
  if (Option.isNone(screen) || Option.isNone(interaction)) return false;
  return yield* canPrompt(screen.value).pipe(
    Effect.mapError((cause) =>
      makeAppError({
        code: "internal",
        detail: "Interaction configuration could not be read.",
        cause,
      }),
    ),
  );
});

const configurableAgents = (ids: ReadonlyArray<string>) =>
  ids.flatMap((id) => (Schema.is(ConfigurableAgentIdSchema)(id) ? [id] : []));

/**
 * The agents a person chooses for a first install whose project names none.
 * Where no question can open, or the answer is nobody, the install refuses
 * with the flag that names them instead.
 */
export const chooseUndetectedAgents = (detections: ReadonlyArray<AgentScopeDetection>) =>
  Effect.gen(function* () {
    const screen = yield* Effect.serviceOption(Output);
    const interaction = yield* Effect.serviceOption(WorkspaceInitializationInteraction);
    if (Option.isNone(screen) || Option.isNone(interaction) || !(yield* canAskUndetectedAgents)) {
      return yield* undetectedAgentsRefusal();
    }
    yield* writeNote(
      screen.value,
      headlineDoc("info", "No coding agents were detected in this project"),
    );
    const agents = configurableAgents(
      yield* interaction.value.selectAgents(undetectedAgentOffer(detections)),
    );
    if (agents.length === 0) return yield* undetectedAgentsRefusal();
    return agents;
  });

/**
 * What an install knows about its scope's agents before a workspace opens: the
 * scope already has settings, its project names agents, or it names none. A
 * scope without settings carries the settings path it found absent.
 */
export const observeFirstInstallAgents = (scope: WorkspaceScope, projectRoot?: AbsolutePath) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const project = projectRoot ?? (yield* ExecutionDirectory).path;
    const root = scope === "user" ? yield* resolveUserWorkspaceRoot() : project;
    const settingsPath = path.join(root, SETTINGS_FILENAME);
    const exists = yield* fs.exists(settingsPath).pipe(
      Effect.mapError((cause) =>
        makeAppError({
          code: "internal",
          detail: "Could not inspect workspace settings",
          cause,
        }),
      ),
    );
    if (exists) return { _tag: "Established" } as const;
    const detections = yield* detectAgentScopeResults(project).pipe(
      Effect.mapError((cause) =>
        makeAppError({
          code: "internal",
          detail: "Could not detect coding agents",
          cause,
        }),
      ),
    );
    const agents = configurableAgents(
      detections.flatMap(({ agent, project: detected }) => (detected ? [agent.id] : [])),
    );
    return agents.length > 0
      ? ({ _tag: "Detected", agents, settingsPath } as const)
      : ({ _tag: "Undetected", detections, settingsPath } as const);
  });

/** How a scope without settings came to hold a workspace. */
export type FirstUse =
  | { readonly _tag: "SetUp" }
  | { readonly _tag: "Minimal"; readonly agents: ReadonlyArray<ConfigurableAgentId> };

/** The workspace a command opens once first use is settled. */
export const firstUseWorkspace = (scope: WorkspaceScope, firstUse: FirstUse) =>
  firstUse._tag === "SetUp"
    ? { scope }
    : // No instruction choice is recorded: nobody was asked, so none was made.
      { scope, initialSettings: { agents: [...firstUse.agents] } };

const screenFailure = (cause: unknown) =>
  makeAppError({
    code: "internal",
    detail: "The workspace setup interaction could not be displayed.",
    cause,
  });

/** Standalone init and first-use setup install the embedded skill in the setup transaction. */
export const workspaceSetupOptions = {
  bundledSkill: installBundledAxmSkill.pipe(Effect.mapError(toAppError)),
};

/**
 * Set the scope up as `axm init` does, asking what it asks. Agents a request
 * names settle that question; a declined plan cancels the command that needed
 * the workspace, having written nothing. A caller that has just found the
 * settings absent, with nothing asked or written since, may hand that absence
 * in so preparation does not probe the same path again.
 */
export const setUpFirstUse = (args: {
  readonly scope: WorkspaceScope;
  readonly agents: ReadonlyArray<string>;
  readonly observedSettingsAbsentAt?: string;
}) =>
  Effect.gen(function* () {
    const screen = yield* Output;
    const path = yield* Path.Path;
    const executionDirectory = yield* ExecutionDirectory;
    const prepared = yield* SetupWorkspace.prepare({
      scope: args.scope,
      ...(args.agents.length > 0 ? { agents: args.agents } : {}),
      nonInteractive: false,
      projectRoot: executionDirectory.path,
      telemetryEnabled: false,
      ...(args.observedSettingsAbsentAt === undefined
        ? {}
        : {
            observedSettings: { settingsPath: args.observedSettingsAbsentAt, exists: false },
          }),
    }).pipe(Effect.mapError(coerceConfigurationFailure));
    if (prepared._tag === "ApprovalRequired") {
      return yield* makeAppError({
        code: "internal",
        detail: "Interactive first-use setup was refused as unattended",
      });
    }
    const pending = yield* PendingInstall;
    const where = formatDisplayPath(path, path.dirname(prepared.settingsPath));
    yield* writeNote(
      screen,
      pending
        ? headingDoc(
            `Setting up ${args.scope === "project" ? (projectDirectoryName(where) ?? where) : "your user workspace"}`,
          )
        : initTitleDoc({
            preview: false,
            where,
            scope: args.scope,
          }),
    ).pipe(Effect.mapError(screenFailure));
    const transition = yield* SetupWorkspace.previewOrApply(prepared, workspaceSetupOptions).pipe(
      Effect.provide(
        setupWorkspaceLayer({ scope: args.scope, projectRoot: executionDirectory.path }),
      ),
      Effect.mapError(coerceConfigurationFailure),
    );
    if (transition.cancelled) {
      return yield* new WorkspaceInitializationCancelled({ message: "Initialization cancelled" });
    }
    const agentIds = transition.settings.agents ?? [];
    const outcome =
      agentIds.length > 0
        ? `Initialized workspace for ${list(agentIds.map(agentDisplayName))}`
        : "Initialized workspace without agents";
    if (!pending)
      yield* writeNote(screen, headlineDoc("ok", outcome)).pipe(Effect.mapError(screenFailure));
    const setUp: FirstUse = { _tag: "SetUp" };
    return setUp;
  });

/**
 * Open the workspace a command needs, establishing it on first use. A command
 * with nothing to ask before its workspace exists settles first use up front.
 */
export const withFirstUse =
  (args: {
    readonly scope: WorkspaceScope;
    readonly agents: ReadonlyArray<ConfigurableAgentId>;
    readonly preview: boolean;
  }) =>
  <A, R>(program: Effect.Effect<A, ExpectedCliError, R>) =>
    Effect.gen(function* () {
      const observed = yield* observeFirstInstallAgents(args.scope);
      if (observed._tag === "Established") return yield* program.pipe(withWorkspace(args.scope));
      const firstUse: FirstUse =
        (yield* canAskUndetectedAgents) && !args.preview
          ? // Only a screen check separates this observation from setup's
            // preparation, so it decides from the absence just observed.
            yield* setUpFirstUse({
              scope: args.scope,
              agents: args.agents,
              observedSettingsAbsentAt: observed.settingsPath,
            })
          : {
              _tag: "Minimal",
              agents:
                args.agents.length > 0
                  ? args.agents
                  : observed._tag === "Detected"
                    ? observed.agents
                    : yield* chooseUndetectedAgents(observed.detections),
            };
      return yield* program.pipe(withWorkspace(firstUseWorkspace(args.scope, firstUse)));
    });
