import * as textFormat from "./screen/paint-text.js";
import { writeNote, Output } from "./screen/index.js";
import { NetworkDisabled, axmBooleanEnabled } from "@agentxm/host-primitives";
import type { OutputWriteFailed } from "./screen/streams.js";
/**
 * Startup update check integration.
 *
 * The check itself — suppression, the cached latest release, the
 * notification a fresh cache justifies, and the bounded background
 * revalidation — belongs to `@agentxm/cli-maintenance`. This module supplies the
 * two things only the application knows: the runtime signals the skip context
 * is derived from (parsed route, output mode, TTY, agent session) and the surface
 * the notification is printed on.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Scope from "effect/Scope";
import {
  checkStartupUpdate,
  type LatestReleaseCheck,
  type UpdateCheckCache,
} from "@agentxm/cli-maintenance/self-update/application";
import type { AvailableUpdate } from "@agentxm/cli-maintenance/self-update/domain";

import { isAgentSession } from "./cli-flags/index.js";

export interface UpdateCheckContextInputs {
  readonly route: ReadonlyArray<string>;
  readonly isNonInteractive: boolean;
  readonly isJsonOutput: boolean;
  /** Stderr TTY detection captured by the screen boundary. */
  readonly isStderrTTY?: boolean | undefined;
  /** State `AXM_NO_UPDATE_CHECK` instead of reading it from configuration. */
  readonly noUpdateCheckEnv?: boolean | undefined;
  /** State agent-session detection instead of reading it from configuration. */
  readonly isAgentSession?: boolean | undefined;
}

/**
 * The environment signals the skip context reads from configuration. A
 * configuration failure suppresses this optional check; it cannot fail the
 * command.
 */
const environmentSignals = Effect.all({
  noUpdateCheckEnv: Effect.map(Config.option(Config.String("AXM_NO_UPDATE_CHECK")), (value) =>
    axmBooleanEnabled(Option.getOrUndefined(value)),
  ),
  isAgentSession,
}).pipe(Effect.catch(() => Effect.succeed({ noUpdateCheckEnv: true, isAgentSession: false })));

const skipContext = (inputs: UpdateCheckContextInputs) =>
  Effect.map(environmentSignals, (signals) => ({
    isJsonOutput: inputs.isJsonOutput,
    isUpgradeCommand: inputs.route[0] === "upgrade",
    isNonInteractive: inputs.isNonInteractive,
    isStderrTTY: inputs.isStderrTTY ?? false,
    isAgentSession: inputs.isAgentSession ?? signals.isAgentSession,
    noUpdateCheckEnv: inputs.noUpdateCheckEnv ?? signals.noUpdateCheckEnv,
  }));

// -----------------------------------------------------------------------------
// Notification printing
// -----------------------------------------------------------------------------

export type NotificationPrinter = (message: string) => Effect.Effect<void>;

const notificationMessage = (update: AvailableUpdate, audience: "human" | "agent"): string =>
  audience === "agent"
    ? `AXM_UPDATE_AVAILABLE current=${update.current} latest=${update.latest} command="axm upgrade"`
    : `axm ${update.latest} is available (you have ${update.current}), run axm upgrade`;

/**
 * Dispatch starts optional work only after Effect CLI accepts a handler.
 * A scoped refresh can overlap execution. Notify an agent immediately and
 * show people the notice once the command succeeds, retaining delivery errors.
 */
export const withUpdateCheck = <A, E, R>(
  dispatch: (
    start: (
      inputs: UpdateCheckContextInputs,
    ) => Effect.Effect<void, OutputWriteFailed, UpdateCheckCache | LatestReleaseCheck | Output>,
  ) => Effect.Effect<A, E, R>,
  options: {
    readonly localVersion: string;
    readonly printNotification?: NotificationPrinter | undefined;
  },
) =>
  Effect.scopedWith((scope) =>
    Effect.gen(function* () {
      let after: Effect.Effect<void, OutputWriteFailed> = Effect.void;
      const result = yield* dispatch((inputs) =>
        Effect.gen(function* () {
          if (yield* NetworkDisabled) return;
          const context = yield* skipContext(inputs);
          const outcome = yield* checkStartupUpdate({
            localVersion: options.localVersion,
            context,
          }).pipe(Scope.provide(scope));
          if (outcome._tag === "Skipped" || Option.isNone(outcome.notification)) return;

          const audience = context.isAgentSession ? "agent" : "human";
          const screen = yield* Output;
          const message = notificationMessage(outcome.notification.value, audience);
          const printed =
            options.printNotification?.(message) ??
            writeNote(screen, [
              textFormat.paragraph({
                text: message,
                ...(audience === "human" ? { tone: "dim" } : {}),
              }),
            ]);
          if (audience === "agent") yield* printed;
          else after = printed;
        }),
      );
      yield* after;
      return result;
    }),
  );
