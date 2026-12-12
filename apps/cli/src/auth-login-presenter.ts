import {
  ask,
  waitForHandoff,
  writeInstruction,
  writeNote,
  Output,
  paragraphDoc,
  WaitAbandoned,
  OutputWriteFailed,
  askFailureFields,
  type AskFailure,
  type AskFailureWording,
} from "./screen/index.js";
/**
 * CLI implementation of the auth login presentation seam.
 *
 * Owns all sign-in wording, suggestion sets, lifecycle unit labels, and
 * handoff guidance for the device and loopback sign-in flows.
 */

import { Prompt } from "effect/cli";
import { ConfigError } from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { observeChildUnit, observeUnit } from "@agentxm/workspace-kernel/operations";

import {
  AuthInteractionAbandoned,
  RegistryAccessFailed,
  AuthLoginPresenter,
  DeviceLoginInteraction,
  handoffUrl,
  type AuthLoginPresenterService,
  type AuthLoginProgress,
  type HumanHandoff,
} from "@agentxm/registry-access/authentication";

import {
  authProgressLabel,
  authProgressUnitId,
  deviceCodeFallbackNote,
  existingSessionNote,
  handoffWaitView,
  loopbackBrowserOutcomeView,
  loopbackStartView,
  terminalSignInBrief,
  rejectedStoredCredentialsNote,
} from "./root/auth/view.js";

/** The one failure a wait adds to whatever the awaited effect can already fail with. */
const isWaitAbandoned = (error: unknown): error is WaitAbandoned => error instanceof WaitAbandoned;

/** Replacing a live session is the risk here, so the default is to keep it. */
const replaceSession = "Log in with a different account?";

const authWording: AskFailureWording = {
  configuration: "Authentication interaction configuration could not be read.",
  output: "The authentication output could not be delivered.",
};

/** A question or an output that did not reach the person, as the capability reports it. */
const deliveryFailure = (cause: AskFailure) =>
  new RegistryAccessFailed(askFailureFields(cause, authWording));

export const AuthLoginPresenterLive = Layer.effect(
  AuthLoginPresenter,
  Effect.gen(function* () {
    const screen = yield* Output;
    const required = <A, E, R>(effect: Effect.Effect<A, E | OutputWriteFailed | ConfigError, R>) =>
      effect.pipe(
        Effect.catchIf(
          (error): error is OutputWriteFailed | ConfigError =>
            error instanceof OutputWriteFailed || error instanceof ConfigError,
          (cause) => Effect.fail(deliveryFailure(cause)),
        ),
      );
    const interaction = yield* DeviceLoginInteraction;
    return {
      withProgress: <A, E, R>(progress: AuthLoginProgress, run: () => Effect.Effect<A, E, R>) =>
        observeUnit(
          { id: authProgressUnitId(progress), label: authProgressLabel(progress) },
          run(),
        ),
      awaitHuman: <A, E, R>(
        handoff: HumanHandoff,
        awaited: Effect.Effect<A, E, R>,
      ): Effect.Effect<A, E | AuthInteractionAbandoned | RegistryAccessFailed, R> =>
        Effect.gen(function* () {
          const view = handoffWaitView(handoff);
          // The wait is the unit: its lifecycle remains paused for
          // as long as a person has not finished elsewhere.
          return yield* waitForHandoff(
            screen,
            view,
            observeChildUnit({ id: view.subject, label: view.label }, awaited),
            {
              open: interaction.openBrowser(handoffUrl(handoff)),
              copy: interaction.copyToClipboard(handoffUrl(handoff)),
            },
          ).pipe(
            // Stopping a wait is the capability's own abandonment, so nothing
            // below this port ever sees a terminal concept.
            Effect.catchIf(isWaitAbandoned, (stopped) =>
              Effect.fail(new AuthInteractionAbandoned({ message: stopped.message })),
            ),
          );
        }).pipe(required),
      notePendingApproval: (result) =>
        required(writeInstruction(screen, terminalSignInBrief(result))),
      presentLoopbackStart: (start) =>
        Effect.forEach(
          loopbackStartView(start),
          (entry) =>
            entry.instruction === true
              ? writeInstruction(screen, entry.doc)
              : writeNote(screen, entry.doc),
          { discard: true },
        ).pipe(required),
      noteLoopbackBrowserOutcome: (opened) => {
        const entry = loopbackBrowserOutcomeView(opened);
        return required(
          entry.instruction === true
            ? writeInstruction(screen, entry.doc)
            : writeNote(screen, entry.doc),
        );
      },
      noteDeviceCodeReplaced: () =>
        required(writeInstruction(screen, paragraphDoc("That code expired. Here's a new one."))),
      noteBrowserSignInRestarted: () =>
        required(
          writeInstruction(screen, paragraphDoc("Browser sign-in timed out. Opening it again.")),
        ),
      noteNewAccountDeviceSignIn: () =>
        required(
          writeInstruction(
            screen,
            paragraphDoc("Use Sign up on the sign-in page to create your account."),
          ),
        ),
      noteExistingSession: (handle) => required(writeNote(screen, existingSessionNote(handle).doc)),
      noteRejectedStoredCredentials: required(writeNote(screen, rejectedStoredCredentialsNote.doc)),
      noteDeviceCodeFallback: (reason) => {
        const entry = deviceCodeFallbackNote(reason);
        return required(
          entry.instruction === true
            ? writeInstruction(screen, entry.doc)
            : writeNote(screen, entry.doc),
        );
      },
      // A cancellation is the person's own abandonment, never a failure.
      confirmSessionReplacement: () =>
        ask(screen, Prompt.Confirm({ message: replaceSession, initial: false }), {
          message: replaceSession,
        }).pipe(
          Effect.map((yes) => (yes ? ("replace" as const) : ("keep" as const))),
          Effect.mapError((error) =>
            error._tag === "QuestionCancelled"
              ? new AuthInteractionAbandoned({ message: error.message })
              : deliveryFailure(error),
          ),
        ),
    } satisfies AuthLoginPresenterService;
  }),
);
