import { ExitCode, SignalExitCode } from "./app-error/index.js";
import { duration, observeOperation, Output } from "./screen/index.js";
/**
 * Plan<StepRequirements>-family operation lifecycle wrapper.
 *
 * Owns the lifecycle fact a handler body cannot own for itself:
 * **interruption**. An external termination request resolves through the
 * normal lifecycle: the body's interruption is converted — from the operation
 * journal the executor maintains — into a terminal result with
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
  RegistryRequestObservation,
  type RegistryRetryWait,
  makeOperationExtractionBudget,
  makeOperationBufferedArchiveBudget,
  MAX_OPERATION_BUFFERED_ARCHIVE_BYTES,
} from "@agentxm/registry-client";

import {
  observeLifecycleForTelemetry,
  recordCommandCompletion,
  startProductActivity,
  type ProductActivityIntent,
} from "./cli-runtime/index.js";
import {
  OperationJournal,
  requestedInterruptionSignal,
  OperationLifecycle,
  getOperationJournal,
  makeOperationJournal,
  makeOperationLifecycle,
  observeSourceWork,
  publishPhaseStarted,
  publishWaitEnded,
  publishWaiting,
  makeInterruptionResult,
  type AtomicityClass,
  type OperationMode,
  type OperationPresentation,
  renderCommandInvocation,
  type CommandInvocation,
} from "@agentxm/workspace-kernel/operations";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";

import { OperationInvocation } from "./cli-runtime/operation-invocation.js";
import {
  resultCompletion,
  failedResultCompletion,
  type ResultVerdict,
} from "./cli-runtime/result-completion.js";
import { observeLifecycleForTracing } from "./cli-runtime/lifecycle-tracing.js";
import { annotateInvocationTrace } from "./cli-runtime/trace-invocation.js";

import {
  WorkspaceLocation,
  withPreparationResources,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  FootprintRecorder,
  makeFootprintRecorder,
  readFootprint,
} from "@agentxm/workspace-kernel/settlement";

import { emitOperationResult } from "./operation-output.js";

export interface OperationLifecycleArgs {
  readonly mode: "preview" | "apply";
  /** Operation name for a result produced before planning completes. */
  readonly planName: string;
  /**
   * The command family's statically declared atomicity, for a result
   * produced before the journal exists. Defaults to `closure-atomic`.
   */
  readonly declaredAtomicity?: AtomicityClass;
  readonly presentation?: OperationPresentation;
  readonly productActivity?: ProductActivityIntent;
}

export interface LiveOperationArgs {
  readonly presentation?: OperationPresentation;
  /** Operation name observers render; never a formatted phrase. */
  readonly name: string;
  readonly mode: OperationMode;
  readonly productActivity?: ProductActivityIntent;
}

const registryWork: Partial<Record<RegistryRetryWait["purpose"], string>> = {
  index: "Registry index",
  "exact-version": "Registry version",
  metadata: "Registry metadata",
  listing: "Registry listing",
  eligibility: "Registry access",
  download: "Registry package",
  discovery: "Registry discovery",
};

const retryTask: Record<RegistryRetryWait["purpose"], string> = {
  index: "Checking the registry again",
  "exact-version": "Checking the version again",
  metadata: "Checking the registry again",
  listing: "Listing extensions again",
  owner: "Looking up the owner again",
  eligibility: "Checking access again",
  download: "Retrying the download",
  existence: "Checking the registry again",
  publish: "Retrying publication",
  preview: "Retrying the publish preview",
  visibility: "Retrying the visibility request",
  discovery: "Looking for packages again",
  other: "Retrying the registry request",
};

const retryDetail = (
  { operation, purpose, nextAttempt, maxAttempts, delayMillis }: RegistryRetryWait,
  machine: boolean,
) => {
  const attempt = `${String(nextAttempt)} of ${String(maxAttempts)}`;
  // Preserve the existing machine detail, including fractional millisecond delays.
  if (machine) {
    const delay = delayMillis < 1_000 ? `${String(delayMillis)}ms` : duration(delayMillis);
    return `${operation} retry ${attempt} after ${delay}`;
  }
  return `${retryTask[purpose]} in ${duration(delayMillis)}. Attempt ${attempt}`;
};

/**
 * Run a body as one observed operation: create the lifecycle broadcast,
 * attach the Output's observer and telemetry before anything publishes,
 * announce the start, and on every exit settle (unless the body already did)
 * and wait for lossless observers to drain, bounded so exit never hangs.
 *
 * Non-plan commands render their result after all progress has drained.
 */
export const withLiveOperation = <A, E, R>(
  args: LiveOperationArgs,
  body: Effect.Effect<A, E, R>,
  completion?: (value: A) => ResultVerdict,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* annotateInvocationTrace({ "axm.operation.mode": args.mode });
      const screen = yield* Output;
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
      yield* observeOperation(screen, lifecycle, args.presentation);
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
        withSharedGitDiscoveryCheckouts,
        withPreparationResources,
        Effect.provideService(OperationRequestBudget, requestBudget),
        Effect.provideService(OperationExtractionBudget, extractionBudget),
        Effect.provideService(OperationBufferedArchiveBudget, bufferedArchiveBudget),
        Effect.provideService(OperationScratchBudget, scratchBudget),
        Effect.provideService(RegistryRequestObservation, {
          observe: (purpose, request) => {
            const label = registryWork[purpose];
            return label &&
              args.presentation &&
              ["install", "update", "sync"].includes(args.presentation.verb.imperative)
              ? observeSourceWork(label, request)
              : request;
          },
          waiting: (retry) =>
            publishWaiting({
              blockingClass: "external-blocked",
              subject: `registry-retry:${retry.requestId}`,
              detail: retryDetail(retry, screen.machine),
            }),
          ended: (requestId) => publishWaitEnded(`registry-retry:${requestId}`),
        }),
        Effect.onExit((exit) =>
          Effect.gen(function* () {
            // Some producers settle before delivery. Neither delivery failures nor
            // an interruption during delivery can replace their acknowledged effects.
            if (yield* lifecycle.settled) return;
            if (Exit.isSuccess(exit)) {
              const decision: ResultVerdict = completion?.(exit.value) ?? {
                outcome:
                  args.mode === "query"
                    ? "completed"
                    : args.mode === "preview"
                      ? "previewed"
                      : "applied",
                exitCode: ExitCode.Success,
              };
              yield* resultCompletion({ ...decision, mode: args.mode });
              return;
            }
            yield* resultCompletion(
              Cause.hasInterruptsOnly(exit.cause)
                ? {
                    mode: args.mode,
                    outcome: "interrupted",
                    exitCode: SignalExitCode[yield* requestedInterruptionSignal],
                  }
                : failedResultCompletion(args.mode, Cause.squash(exit.cause)),
            );
          }),
        ),
        Effect.provideService(OperationLifecycle, lifecycle),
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
                ...(args.presentation === undefined ? {} : { presentation: args.presentation }),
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
                    const signal = yield* requestedInterruptionSignal;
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
                    const operationResult = makeInterruptionResult(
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
                    const { exitCode } = yield* emitOperationResult(operationResult);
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
