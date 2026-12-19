/**
 * The command shell every `axm uninstall` route shares.
 *
 * The feature settles which extensions the selector names and resolves the
 * removal; this module turns flags into an execution intent, typed refusals
 * into the error envelope, and the outcome into the report a person reads —
 * including the no-op wording for a selector that matched nothing. The words
 * a type's report and generated typed route use come from the per-type
 * presentation table, so the root and typed forms of one removal read the same.
 */

import { Output } from "../../screen/index.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Param, Argument, Command } from "effect/cli";

import {
  UninstallExtensions,
  type UninstallExtensionsRequest,
} from "@agentxm/workspace-features/lifecycle";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { withArgvTracking } from "../../cli-runtime/index.js";

import { discardModifiedFlag } from "../../cli-flags/index.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { failureToAppError } from "../../app-error/conversions.js";
import { emitOperationResult, retryCanHelp } from "../../operation-output.js";
import { extensionTypePresentation, inspectExtension } from "../extension-type-presentation.js";
import { withManagedOutputOverrides, withRuntime, withWorkspace } from "../../runtime.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "./command-capabilities.js";
import { makePublicPositionalPlanInvocation, retrySuggestion } from "./confirmation-recovery.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";

export interface UninstallCommandArgs {
  readonly request: UninstallExtensionsRequest;
  readonly preview: boolean;
  /** What the person typed, reproduced as the recovery line's positional. */
  readonly recoveryPositionals: ReadonlyArray<string>;
}

/**
 * What progress calls the operation before planning settles which
 * extensions the selector names. The root route accepts every type, so it
 * names the operation generically; the plan the feature settles carries its
 * own type-specific name, which is what the result document reports.
 */
const liveName = (type: Option.Option<InstallableExtensionType>): string =>
  Option.match(type, {
    onNone: () => "Uninstall extension",
    onSome: (type) =>
      type === "mcp-server"
        ? "Remove MCP connection"
        : `Uninstall ${extensionTypePresentation(type).noun.singular}`,
  });

const body = (args: UninstallCommandArgs) =>
  Effect.gen(function* () {
    const candidate = yield* UninstallExtensions.prepare(args.request).pipe(
      Effect.mapError(failureToAppError),
    );
    const { inspect, route, noun } = extensionTypePresentation(candidate.type);

    const { execution, recovery } = yield* makePublicPositionalPlanInvocation(
      { preview: args.preview },
      args.recoveryPositionals,
    );
    const operationResult = yield* UninstallExtensions.previewOrApply(candidate, execution).pipe(
      Effect.mapError(failureToAppError),
    );

    const screen = yield* Output;
    const retainedBy = [
      ...new Set(operationResult.units.flatMap((unit) => unit.artifact?.retainedByPacks ?? [])),
    ];
    if (retainedBy.length === 0 && deriveOperationOutcome(operationResult) === "no-op") {
      const { verb } = UninstallExtensions.presentation(candidate.type);
      // The registry FQN the person typed is not what a report calls the
      // extension: the settled removal names the same subject a typed route
      // would have named.
      yield* emitOperationResult(operationResult, {
        context: { subjectType: candidate.type },
        recovery,
        message: Option.match(candidate.literalName, {
          onSome: (name) => `Nothing to ${verb.imperative} for ${route}/${name}`,
          onNone: () => `No ${noun.plural} ${verb.past.toLowerCase()}`,
        }),
      });
      return;
    }

    yield* emitOperationResult(operationResult, {
      context: { subjectType: candidate.type },
      recovery,
      // An uninstall converges from the state the workspace is now in, so the
      // invocation the person typed is what tries the rest again.
      suggestions: ({ unsettled }) =>
        unsettled.length === 0 || !retryCanHelp(unsettled)
          ? retainedBy.length > 0
            ? retainedBy.map((pack) => inspectExtension("pack", pack))
            : screen.machine
              ? [inspect]
              : []
          : [retrySuggestion("Try removing what is left again", recovery), inspect],
    });
  });

/** Run one uninstall route end to end. */
export const runUninstallCommand = (args: UninstallCommandArgs) =>
  withOperationLifecycle(
    {
      mode: args.preview ? "preview" : "apply",
      planName: liveName(args.request.type),
      presentation: UninstallExtensions.presentation(Option.getOrUndefined(args.request.type)),
    },
    body(args),
  );

/** Generate a typed uninstall route from the same words as its result. */
export const makePerTypeUninstallCommand = (type: InstallableExtensionType) => {
  const { route, noun, exampleName } = extensionTypePresentation(type);
  const config = {
    name: Argument.String("name").pipe(
      Param.withDescription(
        type === "mcp-server"
          ? "Local name of the MCP connection to remove"
          : `Name or glob of the ${noun.singular} to uninstall`,
      ),
    ),
    scope: scopeFlag,
    preview: previewCapabilityFlag(),
    discardModified: discardModifiedFlag,
  } as const;
  return Command.make("uninstall", config, ({ name, scope, preview, discardModified }) =>
    runUninstallCommand({
      preview,
      request: { type: Option.some(type), selector: name },
      recoveryPositionals: [name],
    }).pipe(withManagedOutputOverrides({ discardModified }), withWorkspace(scope), withRuntime()),
  ).pipe(
    withArgvTracking(config),
    withCommandCapabilities(previewableCapabilities("workspace")),
    Command.withDescription(
      type === "mcp-server"
        ? "Remove an MCP connection and release its extension when no longer needed"
        : type === "hook"
          ? `Uninstall ${noun.article} ${noun.singular} and explicitly withdraw its selected native registrations`
          : `Uninstall ${noun.article} ${noun.singular}`,
    ),
    Command.withExamples([
      {
        command: `axm ${route} uninstall ${exampleName}`,
        description: `Remove ${noun.article} ${noun.singular} you no longer need`,
      },
      {
        command: `axm ${route} uninstall ${exampleName} --preview`,
        description: "Check what would be removed first",
      },
    ]),
  );
};
