import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import {
  awaitDrained,
  settleOperation,
  type OperationMode,
} from "@agentxm/workspace-kernel/operations";
import {
  recordOperationSettlement,
  type OperationSettlement,
  type OperationExit,
} from "./operation-exit.js";
import { setCommandSemanticProperties } from "./telemetry.js";
import { failureToAppError } from "../app-error/conversions.js";
import { ExitCode, exitCodeFor } from "../app-error/index.js";

/** One producer decision, shared by the result, lifecycle, telemetry and exit. */
export type ResultCompletion = OperationSettlement;

/** The live operation already owns its mode. */
export type ResultVerdict = Omit<ResultCompletion, "mode">;

/** Expected cancellation and typed failures keep their meaning after operation start. */
export const failedResultCompletion = (mode: OperationMode, error: unknown): ResultCompletion => {
  if (
    Predicate.hasProperty(error, "_tag") &&
    (error._tag === "QuestionCancelled" ||
      error._tag === "WorkspaceInitializationCancelled" ||
      error._tag === "InstallSelectionCancelled" ||
      error._tag === "AuthInteractionAbandoned")
  )
    return { mode, outcome: "cancelled", exitCode: ExitCode.Success };
  const failure = failureToAppError(error);
  return {
    mode,
    outcome: failure.status === "pending-human" ? "pending-human" : "failed",
    exitCode: exitCodeFor(failure.code),
    failure: {
      code: failure.code,
      phase: "command",
      handled: true,
      ...(failure.diagnostic ?? { kind: "diagnostic.unclassified", operation: "runtime.command" }),
    },
  };
};

/** Record and publish one decision per invocation. A later renderer reuses it.
 * A document with no live operation or explicit verdict is an immediate read. */
export const resultCompletion = (
  completion: ResultCompletion = {
    mode: "query",
    outcome: "completed",
    exitCode: ExitCode.Success,
  },
): Effect.Effect<ResultCompletion, never, OperationExit> =>
  Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      const recorded = yield* recordOperationSettlement(completion);
      if (Option.isSome(recorded)) return recorded.value;
      yield* setCommandSemanticProperties({ "cli.outcome": completion.outcome });
      yield* settleOperation(completion.outcome);
      yield* restore(
        awaitDrained.pipe(
          Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.void }),
        ),
      );
      return completion;
    }),
  );
