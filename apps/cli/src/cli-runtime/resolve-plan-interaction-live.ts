import {
  ask,
  canPrompt,
  writeNote,
  writeGap,
  Output,
  askFailureFields,
  type AskFailureWording,
} from "../screen/index.js";
/**
 * CLI implementation of the plan review and confirmation port.
 *
 * Owns the apply confirmation and the plan display gate for
 * `resolveExecutionCandidate`. Progress is not an interaction: the kernel publishes
 * lifecycle events that the Output observes.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Prompt } from "effect/cli";
import { Verbosity } from "../cli-flags/index.js";
import { releaseAgeDoc } from "../release-age-output.js";
import { presentPlan } from "../operation-view.js";

import {
  PlanInteractionFailed,
  confirmationRecoverySuggestions,
  releaseAgeAdmissions,
  ResolvePlanInteraction,
  type ResolvePlanInteractionService,
} from "@agentxm/workspace-kernel/operations";

const confirmApplyChangesMessage = "Apply changes?";

const confirmationWording: AskFailureWording = {
  configuration: "Interaction configuration could not be read.",
  output: "The confirmation could not be displayed.",
};

/** A risk always needs an explicit yes, even when the user presses Enter. */
export const applyChangesPrompt = (subject: string) =>
  Prompt.Confirm({
    message: `${subject}. ${confirmApplyChangesMessage}`,
    initial: false,
  });

export const ResolvePlanInteractionLive = Layer.effect(
  ResolvePlanInteraction,
  Effect.gen(function* () {
    const screen = yield* Output;
    const verbosity = yield* Verbosity;
    return {
      // The screen's one decision feeds planning, so an unavailable
      // confirmation — machine output, a non-interactive invocation, or a
      // terminal that cannot paint a prompt — resolves as the operation's own
      // blocked outcome, never as a late prompt failure.
      isConfirmationAvailable: canPrompt(screen).pipe(
        Effect.mapError(
          (cause) =>
            new PlanInteractionFailed({
              category: "internal",
              detail: confirmationWording.configuration,
              cause,
            }),
        ),
      ),
      confirmApplyChanges: (recovery, plan) =>
        Effect.gen(function* () {
          const steps = plan.units;
          const target = steps.length === 1 ? steps[0]?.label : undefined;
          const subject =
            target === undefined || plan.name.includes(target)
              ? plan.name
              : `${plan.name} (${target})`;
          const guard = {
            message: confirmApplyChangesMessage,
            suggestions: confirmationRecoverySuggestions(recovery, "interactive"),
          };
          const admissions = releaseAgeDoc(recovery, {
            releaseAgeBypasses: releaseAgeAdmissions(plan, "confirmation"),
          });
          if (admissions.length > 0) yield* writeNote(screen, admissions);
          yield* writeGap(screen);
          const members =
            plan.presentation?.verb.imperative === "migrate" && steps.length === 1
              ? steps[0]?.artifact?.members
              : undefined;
          const removal =
            members?.length === 1 &&
            members[0] &&
            plan.presentation?.removalIds?.includes(members[0].id)
              ? members[0].artifact
              : undefined;
          const pack = removal?.packWithdrawal?.[0];
          const prompt =
            removal === undefined
              ? applyChangesPrompt(subject)
              : Prompt.Confirm({
                  message:
                    pack === undefined
                      ? "Remove this extension?"
                      : pack.removedMembers.length === 0
                        ? "Remove this pack and keep all members?"
                        : "Remove this pack and its exclusive members?",
                  initial: false,
                });
          const approved = yield* ask(screen, prompt, guard);
          yield* writeGap(screen);
          return approved ? ("approved" as const) : ("declined" as const);
        }).pipe(
          Effect.catchTag("QuestionCancelled", () => Effect.succeed("cancelled" as const)),
          Effect.mapError(
            (error) => new PlanInteractionFailed(askFailureFields(error, confirmationWording)),
          ),
        ),
      // Review is durable context, independent of terminal animation. Routine
      // preapproved apply needs only the final result; material risks remain visible.
      presentPlan: (review) =>
        presentPlan(review).pipe(
          Effect.provideService(Output, screen),
          Effect.provideService(Verbosity, verbosity),
        ),
    } satisfies ResolvePlanInteractionService;
  }),
);
