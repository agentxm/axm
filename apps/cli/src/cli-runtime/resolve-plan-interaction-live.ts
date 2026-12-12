import {
  ask,
  canPrompt,
  writeNote,
  writeResult,
  Output,
  askFailureFields,
  type AskFailureWording,
} from "../screen/index.js";
/**
 * CLI implementation of the plan-resolution interaction port.
 *
 * Owns the apply confirmation and the plan display gate for
 * `resolveExecutionCandidate`. Progress is not an interaction: the kernel publishes
 * lifecycle events that the Output observes.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Prompt } from "effect/cli";
import { Verbosity } from "../cli-flags/index.js";
import { planDoc } from "../operation-view.js";

import {
  PlanInteractionFailed,
  confirmationRecoverySuggestions,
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
          const steps = plan.jobs.flatMap((job) => job.steps);
          const target = steps.length === 1 ? steps[0]?.label : undefined;
          const subject =
            target === undefined || plan.name.includes(target)
              ? plan.name
              : `${plan.name} (${target})`;
          const guard = {
            message: confirmApplyChangesMessage,
            suggestions: confirmationRecoverySuggestions(recovery, "interactive"),
          };
          return (yield* ask(screen, applyChangesPrompt(subject), guard))
            ? ("approved" as const)
            : ("declined" as const);
        }).pipe(
          Effect.catchTag("QuestionCancelled", () => Effect.succeed("cancelled" as const)),
          Effect.mapError(
            (error) => new PlanInteractionFailed(askFailureFields(error, confirmationWording)),
          ),
        ),
      // Review is durable context, independent of terminal animation. Routine
      // preapproved apply needs only the final result; material risks remain visible.
      presentPlan: (plan, options) =>
        Effect.gen(function* () {
          if (options.mode === "preview") {
            return yield* writeResult(
              screen,
              planDoc(plan, { mode: "preview", verbosity: verbosity.level }),
            );
          }
          const hasConfirmableRisk = (plan.riskConditions ?? []).some(
            (condition) => condition.level === "confirmable",
          );
          if (!hasConfirmableRisk && verbosity.level !== "verbose" && verbosity.level !== "debug")
            return;
          yield* writeNote(
            screen,
            planDoc(plan, {
              mode: "apply",
              verbosity: hasConfirmableRisk ? "verbose" : verbosity.level,
            }),
          );
        }).pipe(
          Effect.mapError(
            (cause) =>
              new PlanInteractionFailed({
                category: "internal",
                detail: "The plan could not be displayed.",
                cause,
              }),
          ),
        ),
    } satisfies ResolvePlanInteractionService;
  }),
);
