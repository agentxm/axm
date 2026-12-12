/**
 * Plan<StepRequirements>-family operation lifecycle wrapper.
 *
 * Owns the lifecycle fact a handler body cannot own for itself:
 * **interruption**. An external termination request resolves through the
 * normal lifecycle: the body's interruption is converted — from the operation
 * journal the resolution boundary maintains — into a terminal resolution with
 * outcome `interrupted`, a contract-valid document, a stated durable-state
 * disposition, and the signal's exit code.
 *
 * Mutual exclusion is not acquired here: planning, network acquisition,
 * preview, and confirmation run lock-free, and the plan-family apply (or the
 * workspace transaction it delegates to) acquires the workspace transition
 * after confirmation, for revalidation through apply.
 */

import {
  OperationScratchBudget,
  MAX_OPERATION_SCRATCH_BYTES,
  makeOperationScratchBudget,
} from "@agentxm/workspace-kernel/acquisition";
import {
  OperationRequestBudget,
  makeOperationRequestBudget,
  isRelativeWithin,
} from "@agentxm/host-primitives";
import { withSharedGitDiscoveryCheckouts } from "@agentxm/workspace-kernel/sources";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Path from "effect/Path";
import {
  OperationExtractionBudget,
  OperationBufferedArchiveBudget,
  RegistryRetryObservation,
  makeOperationExtractionBudget,
  makeOperationBufferedArchiveBudget,
  MAX_OPERATION_BUFFERED_ARCHIVE_BYTES,
} from "@agentxm/registry-client";

import {
  observeLifecycleForTelemetry,
  recordCommandCompletion,
  requestedInterruptionSignal,
  startProductActivity,
  type ProductActivityIntent,
} from "./cli-runtime/index.js";
import {
  OperationJournal,
  OperationLifecycle,
  getOperationJournal,
  makeOperationJournal,
  makeOperationLifecycle,
  publishPhaseStarted,
  publishWaitEnded,
  publishWaiting,
  resolveInterruption,
  type AtomicityClass,
  type OperationMode,
  type OperationPresentation,
  type SettledOutcome,
  renderCommandInvocation,
  type CommandInvocation,
} from "@agentxm/workspace-kernel/operations";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";

import { OperationInvocation } from "./cli-runtime/operation-invocation.js";
import {
  completeResult,
  failedResultCompletion,
  type ResultCompletion,
} from "./cli-runtime/result-completion.js";
import { observeLifecycleForTracing } from "./cli-runtime/lifecycle-tracing.js";
import { annotateInvocationTrace } from "./cli-runtime/trace-invocation.js";
import { CurrentScreenOperationId, Screen } from "./screen/index.js";
import {
  WorkspaceLocation,
  withPreparationResources,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  FootprintRecorder,
  makeFootprintRecorder,
  readFootprint,
} from "@agentxm/workspace-kernel/settlement";

import { emitOperationResolution } from "./operation-output.js";

export interface OperationLifecycleArgs {
  readonly mode: "preview" | "apply";
  /** Operation name for a resolution produced before planning completes. */
  readonly planName: string;
  /**
   * The command family's statically declared atomicity, for a resolution
   * produced before the journal exists. Defaults to `closure-atomic`.
   */
  readonly declaredAtomicity?: AtomicityClass;
  readonly presentation?: OperationPresentation;
  readonly productActivity?: ProductActivityIntent;
}

export interface LiveOperationArgs {
  /** Operation name observers render; never a formatted phrase. */
  readonly name: string;
  readonly mode: OperationMode;
  /** Outcome a successful body settles with; `completed` for non-plan operations. */
  readonly successOutcome?: SettledOutcome;
  readonly productActivity?: ProductActivityIntent;
}

const settledOutcomeForExit = (
  exit: Exit.Exit<unknown, unknown>,
  success: SettledOutcome,
): SettledOutcome =>
  Exit.isSuccess(exit) ? success : Cause.hasInterruptsOnly(exit.cause) ? "interrupted" : "failed";

/**
 * Run a body as one observed operation: create the lifecycle broadcast,
 * attach the Screen's observer and telemetry before anything publishes,
 * announce the start, and on every exit settle (unless the body already did)
 * and wait for lossless observers to drain, bounded so exit never hangs.
 *
 * Non-plan commands wrap their work — not their result rendering — so the
 * live frame collapses before the settled document prints.
 */
export const withLiveOperation = <A, E, R>(
  args: LiveOperationArgs,
  body: Effect.Effect<A, E, R>,
  completion?: (value: A) => ResultCompletion,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* annotateInvocationTrace({ "axm.operation.mode": args.mode });
      const screen = yield* Screen;
      if (args.mode === "apply" && args.productActivity !== undefined) {
        yield* startProductActivity(args.productActivity);
      }
      const lifecycle = yield* makeOperationLifecycle({ name: args.name, mode: args.mode });
      const requestBudget = yield* makeOperationRequestBudget({ invocation: 4, origin: 4 });
      const extractionBudget = yield* makeOperationExtractionBudget(2);
      const bufferedArchiveBudget = yield* makeOperationBufferedArchiveBudget(
        MAX_OPERATION_BUFFERED_ARCHIVE_BYTES,
      );
      const scratchBudget = yield* makeOperationScratchBudget(MAX_OPERATION_SCRATCH_BYTES);
      yield* screen.observe(lifecycle);
      yield* observeLifecycleForTelemetry(lifecycle);
      yield* observeLifecycleForTracing(lifecycle);
      yield* lifecycle.publish((seq, atMs) => ({
        _tag: "OperationStarted",
        seq,
        atMs,
        operationId: lifecycle.operationId,
        name: args.name,
        mode: args.mode,
      }));
      return yield* body.pipe(
        Effect.tap((value) =>
          Effect.gen(function* () {
            if (yield* lifecycle.settled) return;
            yield* completeResult(
              completion?.(value) ?? {
                mode: args.mode,
                outcome:
                  args.successOutcome ??
                  (args.mode === "query"
                    ? "completed"
                    : args.mode === "preview"
                      ? "previewed"
                      : "applied"),
                exitCode: 0,
              },
            );
          }),
        ),
        Effect.onExit((exit) =>
          Effect.gen(function* () {
            if (Exit.isSuccess(exit)) return;
            // Delivery failure cannot rewrite the producer's already settled effects.
            if (yield* lifecycle.settled) return;
            yield* completeResult(
              Cause.hasInterruptsOnly(exit.cause)
                ? {
                    mode: args.mode,
                    outcome: "interrupted",
                    exitCode: requestedInterruptionSignal() === "SIGTERM" ? 143 : 130,
                  }
                : failedResultCompletion(args.mode, Cause.squash(exit.cause)),
            );
          }),
        ),
        withSharedGitDiscoveryCheckouts,
        withPreparationResources,
        Effect.provideService(OperationRequestBudget, requestBudget),
        Effect.provideService(OperationExtractionBudget, extractionBudget),
        Effect.provideService(OperationBufferedArchiveBudget, bufferedArchiveBudget),
        Effect.provideService(OperationScratchBudget, scratchBudget),
        Effect.provideService(RegistryRetryObservation, {
          waiting: ({ requestId, operation, nextAttempt, maxAttempts, delayMillis }) =>
            publishWaiting({
              blockingClass: "external-blocked",
              subject: `registry-retry:${requestId}`,
              detail: `${operation} retry ${String(nextAttempt)} of ${String(maxAttempts)} after ${delayMillis < 1_000 ? `${String(delayMillis)}ms` : `${String(Math.round(delayMillis / 100) / 10)}s`}`,
            }),
          ended: (requestId) => publishWaitEnded(`registry-retry:${requestId}`),
        }),
        Effect.provideService(OperationLifecycle, lifecycle),
        Effect.provideService(CurrentScreenOperationId, lifecycle.operationId),
        Effect.onExit((exit) =>
          lifecycle
            .settle(settledOutcomeForExit(exit, args.successOutcome ?? "completed"))
            .pipe(
              Effect.andThen(
                lifecycle.drained.await.pipe(
                  Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.void }),
                ),
              ),
            ),
        ),
      );
    }),
  ).pipe(Effect.withSpan("axm.cli.operation", {}, { captureStackTrace: false }));

/**
 * Run a plan-family handler body under the operation lifecycle. The body owns
 * planning, confirmation, apply (which acquires the workspace transition
 * after confirmation), and emit; interruption resolves through the same emit
 * boundary as every other termination.
 */
export const withOperationLifecycle = <A, E, R>(
  args: OperationLifecycleArgs,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.scoped(
    Effect.uninterruptibleMask((restore) =>
      Effect.all({
        journal: makeOperationJournal,
        invocation: Ref.make(Option.none<CommandInvocation>()),
        footprint: makeFootprintRecorder,
        path: Path.Path,
      }).pipe(
        Effect.flatMap(({ journal, invocation, footprint, path }) =>
          restore(
            withLiveOperation(
              {
                name: args.planName,
                mode: args.mode,
                ...(args.productActivity === undefined
                  ? {}
                  : { productActivity: args.productActivity }),
              },
              // This initial lifecycle fact describes the operation's state.
              // The body also contains later phases, whose actual producers
              // own their trace intervals; it is not one resolution interval.
              publishPhaseStarted("resolution").pipe(
                Effect.andThen(body),
                Effect.provideService(OperationJournal, journal),
                Effect.provideService(OperationInvocation, invocation),
                Effect.provideService(FootprintRecorder, footprint),
              ),
            ),
          ).pipe(
            Effect.catchCause((cause) =>
              Cause.hasInterruptsOnly(cause)
                ? Effect.gen(function* () {
                    const state = yield* getOperationJournal.pipe(
                      Effect.provideService(OperationJournal, journal),
                    );
                    const signal = requestedInterruptionSignal() ?? "SIGINT";
                    // The observed footprint travels with the interruption: what
                    // was durably touched before the signal landed.
                    const workspace = yield* WorkspaceLocation;
                    const observed = (yield* readFootprint.pipe(
                      Effect.provideService(FootprintRecorder, footprint),
                    ))
                      .map((entry) => ({
                        path: path.isAbsolute(entry.path)
                          ? path.relative(workspace.baseDir, entry.path)
                          : entry.path,
                        change: entry.change,
                      }))
                      .filter((entry) => isRelativeWithin(path, entry.path))
                      .filter(
                        (entry, index, entries) =>
                          entries.findIndex(
                            (other) => other.path === entry.path && other.change === entry.change,
                          ) === index,
                      )
                      .sort((left, right) =>
                        left.path < right.path ? -1 : left.path > right.path ? 1 : 0,
                      );
                    // An interruption leaves nothing behind in the workspace:
                    // the terminal report's recovery content and the next
                    // run's ordinary convergence carry the retained work. A
                    // restoration failure reports through the transaction's
                    // typed error instead, on this same emit boundary.
                    const resolution = resolveInterruption(
                      {
                        planName: args.planName,
                        mode: args.mode,
                        ...(args.declaredAtomicity === undefined
                          ? {}
                          : { declaredAtomicity: args.declaredAtomicity }),
                        ...(args.presentation === undefined
                          ? {}
                          : { presentation: args.presentation }),
                        replayCommand: Option.getOrUndefined(
                          Option.flatMap(yield* Ref.get(invocation), (value) =>
                            Option.fromUndefinedOr(renderCommandInvocation(value)),
                          ),
                        ),
                      },
                      state,
                      signal,
                      observed,
                    );
                    const { exitCode } = yield* emitOperationResolution(resolution);
                    // Inside the uninterruptible mask: the completion event must
                    // land before the original interruption continues to the process owner.
                    yield* recordCommandCompletion(exitCode);
                    return yield* Effect.failCause(cause);
                  })
                : Effect.failCause(cause),
            ),
          ),
        ),
      ),
    ),
  );
