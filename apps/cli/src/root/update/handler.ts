import {
  publicRecoveryValue,
  type FailureSuggestedAction,
  credentialFreeLocatorRecoveryValue,
  operationPresentation,
  recoveryPositional,
  recoverySwitch,
  type OperationResolution,
} from "@agentxm/workspace-kernel/operations";

import { recordSkillInstalls } from "../../cli-runtime/index.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  UpdateExtensions,
  contextForResolution,
  type UpdateCandidate,
} from "@agentxm/workspace-features/lifecycle";
import { AXM_SKILL_FQN } from "@agentxm/cli-maintenance/official-skill/domain";
import {
  ReleaseAgePosture,
  type TargetedUpdatePublicContext,
} from "@agentxm/workspace-kernel/resolution";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions";

import { emitNoOpOutcome, emitOperationResolution, retryCanHelp } from "../../operation-output.js";
import { toAppError } from "../../app-error/conversions.js";
import {
  makeConfirmationRecovery,
  makePlanInvocation,
  retrySuggestion,
  type PlanInvocation,
} from "../shared/confirmation-recovery.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";
import { INSPECT_INSTALLED } from "../suggested-actions.js";
import { handleWorkspaceUpdate } from "./workspace-update-handler.js";

interface RootUpdateFlags {
  readonly reinstall: boolean;
  readonly preview: boolean;
}

export interface RootUpdateHandlerArgs extends RootUpdateFlags {
  readonly source: Option.Option<string>;
}

/**
 * What to type next when an update is refused. The refusal itself is the
 * feature's; the command that recovers from it is this adapter's, because
 * only the adapter knows how its own routes are spelled. Exported so the
 * argv each blocker recovers through is asserted beside the table itself.
 */
export const blockerSuggestions = (
  context: TargetedUpdatePublicContext | undefined,
  requestedSource?: string,
): ReadonlyArray<FailureSuggestedAction> => {
  // An unclassified context carries no blocker to recover from; the switch
  // below answers only the classified ones, so a ninth blocker is a compile
  // error here rather than a silently empty suggestion list.
  if (context === undefined || context.blocker === undefined) return [];
  const requested = recoveryPositional(
    credentialFreeLocatorRecoveryValue(requestedSource?.trim() ?? context.target.fqn),
  );
  switch (context.blocker) {
    case "not-desired":
      return [
        {
          description: "Install the extension to create direct workspace intent",
          invocation: {
            command: ["install"],
            arguments: [requested],
          },
        },
      ];
    case "disabled":
      return [
        {
          description: "Enable the desired extension before updating it",
          invocation: {
            command: [toExtensionTypePlural(context.target.type), "enable"],
            arguments: [recoveryPositional(publicRecoveryValue(context.target.name))],
          },
        },
      ];
    case "pack-owned-constraint":
      return [
        {
          description: "Rerun without a version range to preserve pack ownership",
          invocation: {
            command: ["update"],
            arguments: [recoveryPositional(publicRecoveryValue(context.target.fqn))],
          },
        },
      ];
    case "incomplete-graph":
      return [
        {
          description: "Preview workspace reconciliation",
          invocation: { command: ["sync"], arguments: [recoverySwitch("--preview", true)] },
        },
      ];
    case "constraint-conflict":
      return context.packs.map((pack) =>
        pack.source === "workspace"
          ? {
              description: `Replace ${pack.fqn}'s authored member constraint`,
              invocation: {
                command: ["packs", "add"],
                arguments: [
                  recoveryPositional(publicRecoveryValue(pack.fqn)),
                  recoveryPositional(publicRecoveryValue(context.target.fqn)),
                ],
              },
            }
          : pack.source !== "registry"
            ? {
                description: `Inspect the configured Pack ${pack.fqn}`,
                invocation: {
                  command: ["packs", "show"],
                  arguments: [recoveryPositional(publicRecoveryValue(pack.fqn))],
                },
              }
            : {
                description: `Update ${pack.fqn} if its owner published a compatible constraint`,
                invocation: {
                  command: ["update"],
                  arguments: [recoveryPositional(publicRecoveryValue(pack.fqn))],
                },
              },
      );
    case "bundled-source":
      return [
        {
          description: "Reinstall the compatible skill embedded in this AXM executable",
          invocation: {
            command: ["skills", "install"],
            arguments: [
              recoverySwitch("--bundled", true),
              recoveryPositional(publicRecoveryValue(AXM_SKILL_FQN)),
            ],
          },
        },
      ];
    case "source-authority":
      return [
        {
          description: "Check the configured source and preview reconciliation",
          invocation: {
            command: ["sync"],
            arguments: [
              recoveryPositional(publicRecoveryValue(context.target.fqn)),
              recoverySwitch("--preview", true),
            ],
          },
        },
      ];
    case "stale-plan":
      return [
        {
          description: "Rerun the command to classify a fresh ownership context",
          invocation: {
            command: ["update"],
            arguments: [requested],
          },
        },
      ];
  }
};

/** Fold the adapter's recovery commands into a refused outcome. */
const withRecovery = (
  resolution: OperationResolution,
  context: TargetedUpdatePublicContext | undefined,
  requestedSource: string,
): OperationResolution => {
  const suggestions = blockerSuggestions(context, requestedSource);
  const escape = suggestions[0];
  if (resolution.blocking === undefined || escape === undefined) return resolution;
  return {
    ...resolution,
    blocking: { ...resolution.blocking, escape },
    suggestions,
  };
};

const targetedInvocation = (args: RootUpdateHandlerArgs, source: string) =>
  Effect.gen(function* () {
    const posture = yield* ReleaseAgePosture;
    return yield* makePlanInvocation(
      { preview: args.preview },
      yield* makeConfirmationRecovery([
        recoverySwitch("--reinstall", args.reinstall),
        recoverySwitch("--ignore-release-age", posture === "ignore"),
        recoveryPositional(credentialFreeLocatorRecoveryValue(source)),
      ]),
    );
  });

const reportTargeted = (
  candidate: Exclude<UpdateCandidate, { readonly outcome: "nothing-configured" }>,
  { execution, recovery }: PlanInvocation,
  requestedSource: string,
) =>
  Effect.gen(function* () {
    const { resolution, installedSkills } = yield* UpdateExtensions.previewOrApply(
      candidate,
      execution,
    );
    yield* recordSkillInstalls(installedSkills);
    const context = candidate.targetedContext;
    const reported = withRecovery(resolution, context, requestedSource);
    yield* emitOperationResolution(reported, {
      context: { subjectType: candidate.subjectType, sourceKind: "registry" },
      recovery,
      // A targeted update names one extension, so the invocation that
      // recovers it is the one the person just typed.
      suggestions: ({ unsettled }) => {
        if (reported.blocking?.escape !== undefined) return [];
        return unsettled.length === 0 || !retryCanHelp(unsettled)
          ? [INSPECT_INSTALLED]
          : [retrySuggestion("Try the extension that did not update again", recovery)];
      },
      ...(context === undefined ? {} : { targetedUpdate: contextForResolution(context, reported) }),
    });
    return reported;
  });

export const handleUpdate = (args: RootUpdateHandlerArgs) =>
  Option.match(args.source, {
    onNone: () =>
      handleWorkspaceUpdate({
        planName: "Update configured extensions",
        planDescription: Option.some("Update configured workspace extensions"),
        flags: { reinstall: args.reinstall, preview: args.preview },
      }),
    onSome: (source) =>
      withOperationLifecycle(
        {
          mode: args.preview ? "preview" : "apply",
          planName: "Update configured extensions",
          productActivity: { activity: "update", activationEligible: false },
          presentation: operationPresentation({
            imperative: "update",
            past: "Updated",
            gerund: "Updating",
          }),
        },
        handleTargetedUpdateBody(args, source).pipe(
          Effect.catchTag("OperationRefused", (failure) => Effect.fail(toAppError(failure))),
        ),
      ),
  });

const handleTargetedUpdateBody = Effect.fn("Update.handleTargeted")(function* (
  args: RootUpdateHandlerArgs,
  source: string,
) {
  const candidate = yield* UpdateExtensions.prepare({
    kind: "targeted",
    reinstall: args.reinstall,
    source,
  });
  if (candidate.outcome === "nothing-configured") {
    yield* emitNoOpOutcome({
      planName: "Update configured extensions",
      message: candidate.message,
    });
    return;
  }
  const invocation = yield* targetedInvocation(args, source);
  return yield* reportTargeted(candidate, invocation, source);
});
