import { recordOperationInvocation } from "../../cli-runtime/operation-invocation.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  acceptExecutionChangesFlag,
  debugFlag,
  directoryFlag,
  jsonFlag,
  nonInteractiveFlag,
  quietFlag,
  verboseFlag,
} from "../../cli-flags/index.js";
import {
  credentialFreeLocatorRecoveryValue,
  publicRecoveryValue,
  recoveryOption,
  recoveryPositional,
  recoverySwitch,
  renderConfirmationRecoveryCommand,
  requestedPlanExecution,
  type CommandInvocation,
  type CommandInvocationArgument,
  type PlanExecution,
  type RequestedPlanIntent,
  type ResolvedUnit,
  type PlanPolicyId,
  namedPolicyRecoverySuggestions,
} from "@agentxm/workspace-kernel/operations";
import {
  ProjectionOutputPosture,
  REPLACE_UNRECORDED_FLAG,
} from "@agentxm/workspace-kernel/projection";
import { AppError, makeAppError } from "../../app-error/index.js";
import { CommandRoute } from "../../cli-runtime/command-route.js";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import {
  installableExtensionTypes,
  isInstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";
import { extensionFromStepKey } from "@agentxm/workspace-kernel/reconciliation";
import { extensionTypePresentation } from "../extension-type-presentation.js";

/**
 * The invocation as a recovery line replays it: the route the dispatcher
 * resolved, followed by the route's own arguments. The command words come from
 * the parser's match against the registered tree, so no route restates its
 * own place in it.
 */
export const makeConfirmationRecovery = (
  arguments_: ReadonlyArray<CommandInvocationArgument>,
): Effect.Effect<CommandInvocation> =>
  Effect.gen(function* () {
    return { command: yield* CommandRoute, arguments: arguments_ };
  });

export const explicitGlobalArguments = Effect.gen(function* () {
  const json = Option.exists(Option.flatten(yield* Effect.serviceOption(jsonFlag)), Boolean);
  const nonInteractive = Option.exists(
    Option.flatten(yield* Effect.serviceOption(nonInteractiveFlag)),
    Boolean,
  );
  const quiet = Option.getOrElse(yield* Effect.serviceOption(quietFlag), () => false);
  const verbose = Option.getOrElse(yield* Effect.serviceOption(verboseFlag), () => false);
  const debug = Option.getOrElse(yield* Effect.serviceOption(debugFlag), () => false);
  const acceptExecution = Option.getOrElse(
    yield* Effect.serviceOption(acceptExecutionChangesFlag),
    () => false,
  );
  const directory = Option.flatten(yield* Effect.serviceOption(directoryFlag));
  const location = yield* Effect.serviceOption(WorkspaceLocation);
  const userScope = Option.exists(location, ({ scope }) => scope === "user");
  return [
    ...Option.toArray(
      Option.map(directory, (value) => recoveryOption("--directory", publicRecoveryValue(value))),
    ),
    ...(userScope
      ? [
          {
            _tag: "Option",
            flag: "--scope",
            value: { _tag: "Public", value: "user" },
          } satisfies CommandInvocationArgument,
        ]
      : []),
    recoverySwitch("--json", json),
    recoverySwitch("--non-interactive", nonInteractive),
    recoverySwitch("--quiet", quiet),
    recoverySwitch("--verbose", verbose && !debug),
    recoverySwitch("--debug", debug),
    recoverySwitch("--accept-execution-changes", acceptExecution),
  ];
});

/**
 * What one invocation hands the kernel, and what it keeps to name itself.
 *
 * The execution carries the parsed intent; the recovery is the invocation as
 * every recovery line replays it — the route's own arguments followed by the
 * explicit global flags — and is the one value the kernel's command renderer
 * reads, whether the line asks for approval, a policy override, or a retry.
 */
export interface PlanInvocation {
  readonly execution: PlanExecution;
  readonly recovery: CommandInvocation;
}

/**
 * The parsed intent a route registered, handed to the one derivation that
 * owns it. `yes` reaches this function only from the routes whose
 * capabilities declare a preapprovable confirmation and therefore register
 * `--yes`; the derivation in `workspace-operations` decides what a preview
 * and an apply each do with it, so no downstream planner sees the raw flag.
 */
export const makePlanInvocation = (
  intent: RequestedPlanIntent,
  recovery: CommandInvocation,
  acceptedPolicies: ReadonlyArray<PlanPolicyId> = [],
): Effect.Effect<PlanInvocation> =>
  Effect.gen(function* () {
    const globalArguments = yield* explicitGlobalArguments;
    const acceptExecution = Option.getOrElse(
      yield* Effect.serviceOption(acceptExecutionChangesFlag),
      () => false,
    );
    const replayed = {
      ...recovery,
      arguments: [
        ...recovery.arguments,
        ...globalArguments,
        recoverySwitch("--preview", intent.preview),
        recoverySwitch("--yes", intent.yes === true),
      ],
    };
    yield* recordOperationInvocation(replayed);
    return {
      execution: requestedPlanExecution({
        intent,
        recovery: replayed,
        acceptedPolicies: new Set<PlanPolicyId>([
          ...acceptedPolicies,
          ...(acceptExecution ? ["accept-execution-changes" as const] : []),
        ]),
      }),
      recovery: replayed,
    };
  });

export const makePublicPositionalPlanInvocation = (
  intent: RequestedPlanIntent,
  positionals: ReadonlyArray<string>,
  acceptedPolicies: ReadonlyArray<PlanPolicyId> = [],
): Effect.Effect<PlanInvocation> =>
  Effect.flatMap(
    makeConfirmationRecovery(
      positionals.map((value) => recoveryPositional(publicRecoveryValue(value))),
    ),
    (recovery) => makePlanInvocation(intent, recovery, acceptedPolicies),
  );

export const makeInstallPlanInvocation = (
  intent: RequestedPlanIntent,
  locators: ReadonlyArray<string>,
  arguments_: ReadonlyArray<CommandInvocationArgument> = [],
): Effect.Effect<PlanInvocation> =>
  Effect.flatMap(
    makeConfirmationRecovery([
      ...arguments_,
      ...locators.map((value) => recoveryPositional(credentialFreeLocatorRecoveryValue(value))),
    ]),
    (recovery) => makePlanInvocation(intent, recovery),
  );

/**
 * The retry a route offers for the units that did not settle: the invocation
 * replayed as the kernel renders it. A recovery whose values cannot be echoed
 * safely is described without a command, exactly as an approval recovery is.
 */
export const retrySuggestion = (
  description: string,
  recovery: CommandInvocation,
): SuggestedAction => {
  const cmd = renderConfirmationRecoveryCommand(recovery, { approval: "none" });
  return cmd === undefined ? { description } : { description, cmd };
};

/** The extension a ledger unit is about, read from its planned step key. */
const typedUnit = (unit: ResolvedUnit<unknown>) => extensionFromStepKey(unit.id);

const INSTALL_SELECTION_FLAGS = new Set([
  "--all",
  ...installableExtensionTypes.map((type) => `--${extensionTypePresentation(type).selectorFlag}`),
]);

const isInstallSelection = (argument: CommandInvocationArgument): boolean =>
  argument._tag !== "Positional" &&
  INSTALL_SELECTION_FLAGS.has(argument.flag) &&
  (argument._tag === "Option" || argument.enabled);

/**
 * An install replayed for the units that did not settle. An invocation that
 * selected extensions from its source — by `--all` or by name — selects only
 * the waiting ones on the retry; one that selected nothing, or whose waiting
 * units are not extensions the selectors can name, is replayed as typed, and
 * the units it already settled converge as no-ops.
 */
export const narrowInstallSelection = (
  recovery: CommandInvocation,
  unsettled: ReadonlyArray<ResolvedUnit<unknown>>,
): CommandInvocation => {
  const units = unsettled.map(typedUnit);
  if (
    unsettled.length === 0 ||
    !recovery.arguments.some(isInstallSelection) ||
    !units.every((unit) => unit !== undefined && isInstallableExtensionType(unit.type))
  ) {
    return recovery;
  }
  return {
    ...recovery,
    arguments: [
      ...recovery.arguments.filter((argument) => !isInstallSelection(argument)),
      ...units.flatMap((unit) =>
        unit !== undefined && isInstallableExtensionType(unit.type)
          ? [
              recoveryOption(
                `--${extensionTypePresentation(unit.type).selectorFlag}`,
                publicRecoveryValue(unit.name),
              ),
            ]
          : [],
      ),
    ],
  };
};

/**
 * A typed update replayed for the units that did not settle: the positional
 * names it carried give way to the names still waiting. A sweep whose
 * waiting units are not extensions a name can select is replayed as typed.
 */
export const narrowUpdateNames = (
  recovery: CommandInvocation,
  unsettled: ReadonlyArray<ResolvedUnit<unknown>>,
): CommandInvocation => {
  const units = unsettled.map(typedUnit);
  if (unsettled.length === 0 || !units.every((unit) => unit !== undefined)) return recovery;
  return {
    ...recovery,
    arguments: [
      ...recovery.arguments.filter((argument) => argument._tag !== "Positional"),
      ...units.map((unit) => recoveryPositional(publicRecoveryValue(unit.name))),
    ],
  };
};

/**
 * A refusal of an unrecorded file at a planned projection path, raised while
 * the command was still planning, offers the invocation replayed with
 * `--replace-unrecorded` — only on a command that registers it. A refusal
 * raised while the plan ran already carries that recovery from the kernel.
 */
export const withUnrecordedOutputRecovery =
  (recovery: CommandInvocation) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.catchIf(
      effect,
      (failure: E) =>
        failure instanceof AppError && failure.problem?.code === "projection-output-unrecorded",
      (failure) =>
        Effect.gen(function* () {
          const posture = yield* ProjectionOutputPosture;
          if (!(failure instanceof AppError) || posture.replaceUnrecorded !== false)
            return yield* Effect.fail(failure);
          const existing = failure.suggestions ?? [];
          const added = namedPolicyRecoverySuggestions(recovery, [REPLACE_UNRECORDED_FLAG]).filter(
            (suggestion) =>
              !existing.some(
                (present) =>
                  present.cmd === suggestion.cmd && present.description === suggestion.description,
              ),
          );
          return yield* Effect.fail(
            makeAppError({
              ...failure,
              cause: failure.cause,
              suggestions: [...added, ...existing],
            }),
          );
        }),
    );
