/**
 * Addressing a suggested command to the workspace scope it must run in.
 *
 * A kernel suggestion spells a route and its arguments; only this application
 * knows which registered routes accept `--scope`. In a user-scope workspace a
 * suggested command is appended `--scope user` exactly when its route takes
 * the flag, it does not already carry one, and the suggestion did not declare
 * itself `global` (a command that runs for the whole installation).
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Context from "effect/Context";
import type * as CliCommand from "effect/cli/Command";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import {
  renderSuggestedAction,
  publicRecoveryValue,
  withInvocationOption,
  type CommandInvocation,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";
import { isWorkspaceFailure } from "../../app-error/failure-catalog.js";
import { type WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { AppError, makeAppError } from "../../app-error/index.js";
import { toAppError } from "../../app-error/conversions.js";
import { directoryFlag } from "../../cli-flags/index.js";
import { commandSpecAt } from "../../cli-parameters.js";

export type AcceptsScope = (path: ReadonlyArray<string>) => boolean;
export const NO_SCOPED_ROUTES: AcceptsScope = () => false;

export const ScopedRoutes = Context.Reference<AcceptsScope>("axm.sh/cli/root/shared/ScopedRoutes", {
  defaultValue: () => NO_SCOPED_ROUTES,
});

/** Ask the parser only about the route a user-scope suggestion would address. */
export const scopedRoutesOf =
  (root: CliCommand.Command.Any): AcceptsScope =>
  (path) =>
    Option.exists(commandSpecAt(root, path), (spec) =>
      spec.flags.some((flag) => flag.scope._tag === "Local" && flag.name === "scope"),
    );

export const ScopedRoutesLive = (root: CliCommand.Command.Any) =>
  Layer.succeed(ScopedRoutes, scopedRoutesOf(root));

/** Keep an explicit execution directory, including relative paths with spaces. */
export const selectedDirectory = Effect.map(Effect.serviceOption(directoryFlag), (option) =>
  Option.getOrUndefined(Option.flatten(option)),
);

/** Address only the target. Never inherit an earlier command's approval switches. */
export const commandForScope = (
  invocation: CommandInvocation,
  scope: WorkspaceScope,
  acceptsScope: AcceptsScope,
  directory?: string,
): CommandInvocation => {
  const supplied = (flag: string) =>
    invocation.arguments.some((arg) => arg._tag !== "Positional" && arg.flag === flag);
  const located =
    directory === undefined || supplied("--directory") || supplied("-C")
      ? invocation
      : withInvocationOption(invocation, "--directory", publicRecoveryValue(directory));
  return scope === "user" && !supplied("--scope") && acceptsScope(invocation.command)
    ? withInvocationOption(located, "--scope", publicRecoveryValue("user"))
    : located;
};

export interface WorkspaceScoping {
  readonly scope: WorkspaceScope;
  readonly routes: AcceptsScope;
  readonly directory: string | undefined;
}

export const suggestionForWorkspace = (
  suggestion: FailureSuggestedAction,
  workspace?: WorkspaceScoping,
): FailureSuggestedAction =>
  workspace === undefined ||
  suggestion.invocation === undefined ||
  suggestion.commandScope === "global"
    ? suggestion
    : {
        ...suggestion,
        invocation: commandForScope(
          suggestion.invocation,
          workspace.scope,
          workspace.routes,
          workspace.directory,
        ),
      };

export const suggestionsForScope = (
  suggestions: ReadonlyArray<FailureSuggestedAction>,
  scope: WorkspaceScope,
  routes: AcceptsScope,
  directory?: string,
): ReadonlyArray<SuggestedAction> =>
  suggestions.map((suggestion) =>
    renderSuggestedAction(suggestionForWorkspace(suggestion, { scope, routes, directory })),
  );

/**
 * The workspace a running command addresses its suggestions to: the scope it
 * ran in, and the routes the running command tree registers with `--scope`.
 * Without a workspace in context the scope is the project's; without a
 * command tree no route takes the flag.
 */
export const currentWorkspaceScoping: Effect.Effect<WorkspaceScoping> = Effect.gen(function* () {
  const location = yield* Effect.serviceOption(WorkspaceLocation);
  return {
    scope: Option.match(location, { onNone: () => "project", onSome: ({ scope }) => scope }),
    routes: yield* ScopedRoutes,
    directory: yield* selectedDirectory,
  };
});

/**
 * Address suggestions to the current workspace. Without a workspace or a
 * command tree in context nothing is addressed, and the suggestions leave
 * only their public fields behind.
 */
export const suggestionsForCurrentWorkspace = (
  suggestions: ReadonlyArray<FailureSuggestedAction>,
) =>
  Effect.map(currentWorkspaceScoping, ({ scope, routes, directory }) =>
    suggestionsForScope(suggestions, scope, routes, directory),
  );

/**
 * A command's failure as the workspace it ran in reports it: a workspace
 * failure projects into its envelope, and each suggested command addresses the
 * workspace's scope unless it runs for the whole installation. Any other
 * failure passes through unchanged.
 */
export const failureForWorkspaceScope = <E>(
  error: E,
  scope: WorkspaceScope,
  routes: AcceptsScope,
  directory?: string,
): E | AppError => {
  const envelope =
    error instanceof AppError ? error : isWorkspaceFailure(error) ? toAppError(error) : undefined;
  if (envelope === undefined) return error;
  if (envelope.suggestions === undefined) return envelope;
  return makeAppError({
    ...envelope,
    cause: envelope.cause,
    suggestions: suggestionsForScope(envelope.suggestions, scope, routes, directory),
  });
};
