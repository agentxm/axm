import {
  publicRecoveryValue,
  recoveryPositional,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";

/**
 * The shared enable/disable command factory and handler for every installable
 * extension type. Each route settles activation through the lifecycle feature,
 * previews or applies it, and renders the outcome.
 *
 * Whatever the outcome, the next step a reader is offered starts with the
 * type's own inspection command from the presentation table: after a change,
 * beside a no-op that named nothing to change, and on a refusal that found
 * the named subject missing.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import { Param, Argument, Command } from "effect/cli";

import {
  resolveRootActivationIntent,
  EnableExtension,
  DisableExtension,
  type EnableExtensionRequest,
  type ActivationCandidate,
  type ActivationUnchanged,
  type ActivationFailure,
} from "@agentxm/workspace-features/lifecycle";
import type { PlanResolutionFailure } from "@agentxm/workspace-kernel/planning";
import { ExtensionFqnSchema } from "@agentxm/extension-model/unstable/extensions";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";

import { AppError, makeAppError } from "../app-error/index.js";
import { failureToAppError } from "../app-error/conversions.js";
import {
  discardModifiedFlag,
  ignoreReleaseAgeFlag,
  replaceUnrecordedFlag,
} from "../cli-flags/index.js";
import { scopeFlag } from "../cli-flags/scope-flag.js";
import { withArgvTracking } from "../cli-runtime/index.js";
import { emitNoOpOutcome, emitOperationResult } from "../operation-output.js";
import {
  withManagedOutputOverrides,
  withReleaseAgePosture,
  withRuntime,
  withWorkspace,
} from "../runtime.js";
import { extensionTypePresentation } from "./extension-type-presentation.js";
import { makePublicPositionalPlanInvocation } from "./shared/confirmation-recovery.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "./shared/command-capabilities.js";
import { withOperationLifecycle } from "../operation-lifecycle.js";

export interface ActivationRequest {
  readonly name: string;
  readonly preview: boolean;
}

interface ActivationCommandArgs extends EnableExtensionRequest {
  readonly enabled: boolean;
  readonly preview: boolean;
}

interface ActivationCommandPresentation {
  readonly planName: string;
  readonly recoveryTarget?: string;
  /** What a settled change offers after the type's inspection command. */
  readonly suggestions: ReadonlyArray<FailureSuggestedAction>;
}

type ActivationPreparer<R> = (
  request: EnableExtensionRequest,
) => Effect.Effect<
  ActivationCandidate | ActivationUnchanged,
  ActivationFailure | PlanResolutionFailure,
  R
>;

const handleSetActivation = <R>(
  args: ActivationCommandArgs,
  presentation: ActivationCommandPresentation,
  prepare: ActivationPreparer<R>,
) =>
  withOperationLifecycle(
    {
      mode: args.preview ? "preview" : "apply",
      planName: presentation.planName,
      productActivity: { activity: "configure", activationEligible: args.enabled },
    },
    handleSetActivationBody(args, presentation, prepare),
  );

const typedPresentation = (
  type: InstallableExtensionType,
  request: ActivationRequest,
  enabled: boolean,
): ActivationCommandPresentation => {
  const { route, noun } = extensionTypePresentation(type);
  return {
    planName: `${enabled ? "Enable" : "Disable"} ${noun.singular}`,
    suggestions: [
      {
        description: "Undo",
        invocation: {
          command: [route, enabled ? "disable" : "enable"],
          arguments: [recoveryPositional(publicRecoveryValue(request.name))],
        },
      },
    ],
  };
};

export const handleEnable = (type: InstallableExtensionType, request: ActivationRequest) =>
  handleSetActivation(
    { type, ...request, enabled: true },
    typedPresentation(type, request, true),
    EnableExtension.prepare,
  );

export const handleDisable = (type: InstallableExtensionType, request: ActivationRequest) =>
  handleSetActivation(
    { type, ...request, enabled: false },
    typedPresentation(type, request, false),
    DisableExtension.prepare,
  );

/**
 * The overrides each verb registers after its subject, in the order its help
 * lists them. Enabling can write projected files again, so it accepts the
 * release-age and unrecorded-file overrides; disabling removes projected
 * files, so it accepts the modified-file override.
 */
const enablePostureFlags = {
  ignoreReleaseAge: ignoreReleaseAgeFlag,
  replaceUnrecorded: replaceUnrecordedFlag,
} as const;
const disablePostureFlags = { discardModified: discardModifiedFlag } as const;

/**
 * One activation verb: the subject's parameters followed by the verb's
 * posture flags, parsed together for the handler that discharges them.
 */
const makeVerbCommand = <
  const Name extends string,
  const Subject extends Command.Command.Config,
  const Postures extends Command.Command.Config,
  E,
  R,
>(
  name: Name,
  subject: Subject,
  postures: Postures,
  handler: (parsed: Command.Command.Config.Infer<Subject & Postures>) => Effect.Effect<void, E, R>,
) => {
  const config = { ...subject, ...postures };
  return Command.make(name, config, handler).pipe(withArgvTracking(config));
};

const makeActivationCommand = (type: InstallableExtensionType, enabled: boolean) => {
  const { route, noun, exampleName } = extensionTypePresentation(type);
  const verb = enabled ? "enable" : "disable";
  const verbTitle = enabled ? "Enable" : "Disable";
  const config = {
    name: Argument.String("name").pipe(
      Param.withDescription(`Name or FQN of the ${noun.singular} to ${verb}`),
    ),
    scope: scopeFlag,
    preview: previewCapabilityFlag(),
  } as const;
  const describe = <Name extends string, Input, ContextInput, E, R>(
    command: Command.Command<Name, Input, ContextInput, E, R>,
  ) =>
    command.pipe(
      withCommandCapabilities(previewableCapabilities("workspace")),
      Command.withDescription(
        type === "mcp-server"
          ? `${verbTitle} an MCP connection`
          : enabled
            ? `Enable a previously disabled ${noun.singular}`
            : `Disable ${noun.article} ${noun.singular} without uninstalling it`,
      ),
      Command.withExamples([
        {
          command: `axm ${route} ${verb} ${exampleName}`,
          description: `${verbTitle} ${noun.article} ${noun.singular}`,
        },
        {
          command: `axm ${route} ${verb} ${exampleName} --preview`,
          description: `Preview ${verb} effects`,
        },
      ]),
    );
  return enabled
    ? makeVerbCommand(
        "enable",
        config,
        enablePostureFlags,
        ({ name, scope, preview, ignoreReleaseAge, replaceUnrecorded }) =>
          handleEnable(type, { name, preview }).pipe(
            withReleaseAgePosture(ignoreReleaseAge),
            withManagedOutputOverrides({ replaceUnrecorded }),
            withWorkspace(scope),
            withRuntime(),
          ),
      ).pipe(describe)
    : makeVerbCommand(
        "disable",
        config,
        disablePostureFlags,
        ({ name, scope, preview, discardModified }) =>
          handleDisable(type, { name, preview }).pipe(
            withManagedOutputOverrides({ discardModified }),
            withWorkspace(scope),
            withRuntime(),
          ),
      ).pipe(describe);
};

export const makeActivationCommands = (type: InstallableExtensionType) => ({
  enableCommand: makeActivationCommand(type, true),
  disableCommand: makeActivationCommand(type, false),
});

const makeRootActivationCommand = (enabled: boolean) => {
  const verb = enabled ? "enable" : "disable";
  const title = enabled ? "Enable" : "Disable";
  const config = {
    extension: Argument.String("extension").pipe(
      Argument.withSchema(ExtensionFqnSchema),
      Param.withDescription("Extension FQN in @owner/<plural-type>/<name> form"),
    ),
    scope: scopeFlag,
    preview: previewCapabilityFlag(),
  } as const;
  const runRoot = <R>(extension: string, preview: boolean, prepare: ActivationPreparer<R>) =>
    Effect.fromResult(resolveRootActivationIntent(extension)).pipe(
      Effect.mapError(failureToAppError),
      Effect.flatMap(({ type, fqn }) =>
        handleSetActivation(
          { type, name: fqn, enabled, preview },
          {
            recoveryTarget: fqn,
            planName: `${title} ${extensionTypePresentation(type).noun.singular}`,
            suggestions: [
              {
                description: "Undo",
                invocation: {
                  command: [enabled ? "disable" : "enable"],
                  arguments: [recoveryPositional(publicRecoveryValue(fqn))],
                },
              },
            ],
          },
          prepare,
        ),
      ),
    );
  const describe = <Name extends string, Input, ContextInput, E, R>(
    command: Command.Command<Name, Input, ContextInput, E, R>,
  ) =>
    command.pipe(
      withCommandCapabilities(previewableCapabilities("workspace")),
      Command.withDescription(
        enabled
          ? "Enable a previously disabled extension"
          : "Disable an extension without uninstalling it",
      ),
      Command.withExamples([
        {
          command: `axm ${verb} @acme/skills/code-review`,
          description: `${title} an extension by FQN`,
        },
        {
          command: `axm ${verb} --preview @acme/hooks/session-audit`,
          description: `Preview ${verb} effects`,
        },
      ]),
    );
  return enabled
    ? makeVerbCommand(
        "enable",
        config,
        enablePostureFlags,
        ({ extension, scope, preview, ignoreReleaseAge, replaceUnrecorded }) =>
          runRoot(extension, preview, EnableExtension.prepare).pipe(
            withReleaseAgePosture(ignoreReleaseAge),
            withManagedOutputOverrides({ replaceUnrecorded }),
            withWorkspace(scope),
            withRuntime(),
          ),
      ).pipe(describe)
    : makeVerbCommand(
        "disable",
        config,
        disablePostureFlags,
        ({ extension, scope, preview, discardModified }) =>
          runRoot(extension, preview, DisableExtension.prepare).pipe(
            withManagedOutputOverrides({ discardModified }),
            withWorkspace(scope),
            withRuntime(),
          ),
      ).pipe(describe);
};

export const rootEnableCommand = makeRootActivationCommand(true);
export const rootDisableCommand = makeRootActivationCommand(false);

/**
 * A refusal that found no such subject is answered with the command that
 * lists what the workspace does hold, appended to whatever the feature
 * offered; every other field of the refusal stands as the feature rendered
 * it, and so does every other refusal.
 */
const withInspection = (error: AppError, inspect: FailureSuggestedAction): AppError =>
  error.code === "not_found"
    ? makeAppError({
        ...error,
        cause: error.cause,
        suggestions: [...(error.suggestions ?? []), inspect],
      })
    : error;

const handleSetActivationBody = <R>(
  args: ActivationCommandArgs,
  presentation: ActivationCommandPresentation,
  prepare: ActivationPreparer<R>,
) =>
  Effect.gen(function* () {
    const { inspect } = extensionTypePresentation(args.type);
    const candidate = yield* prepare({
      type: args.type,
      name: args.name,
    }).pipe(Effect.mapError((failure) => withInspection(failureToAppError(failure), inspect)));

    if (candidate._tag === "Unchanged") {
      yield* emitNoOpOutcome({
        planName: presentation.planName,
        planDescription: `${args.enabled ? "Enable" : "Disable"} ${candidate.name}`,
        message: candidate.message,
        suggestions: [inspect],
      });
      return;
    }

    const { execution, recovery } = yield* makePublicPositionalPlanInvocation(args, [
      presentation.recoveryTarget ?? candidate.name,
    ]);
    const operationResult = yield* DisableExtension.previewOrApply(candidate, execution).pipe(
      Effect.mapError(failureToAppError),
    );
    yield* emitOperationResult(operationResult, {
      recovery,
      suggestions: ({ outcome }) =>
        outcome === "applied" ? [inspect, ...presentation.suggestions] : [inspect],
    });
  });
