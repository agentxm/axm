/**
 * Operation lifecycle events — the one live contract between a running
 * operation and everything that observes it.
 *
 * An operation publishes schema-backed, typed lifecycle events (operation and
 * phase transitions, unit start, progress, and settlement, waiting reasons, and
 * exactly one terminal settled event) to an invocation-scoped broadcast.
 * Observers — the human live frame, the machine event writer, telemetry —
 * subscribe independently; none of them controls execution or keeps a second
 * account of what happened. Events carry identifiers, labels, counts, and
 * states, never presentation phrases; wording belongs to the observer.
 *
 * Broadcast policy: the publisher is unbounded and never applies backpressure.
 * Lifecycle events are discrete state transitions, so their count is bounded
 * by the planned units; continuous measurements such as downloaded bytes are
 * throttled at the producer and never published per chunk. Every operation
 * ends with a settled event, and settled output waits on the drain latch that
 * lossless subscribers complete. Publishing is a no-op when no broadcast is
 * provided.
 */

import { collectSensitiveStrings, redactCredentialText } from "@agentxm/host-primitives";
import { ProposedChangeSchema } from "./artifact-change.js";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Latch from "effect/Latch";
import * as MutableRef from "effect/MutableRef";
import * as Option from "effect/Option";
import * as PubSub from "effect/PubSub";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as Scope from "effect/Scope";
import * as Context from "effect/Context";
import * as Stream from "effect/Stream";

import { BlockingClassSchema } from "./plan.js";
import { ErrorCodeSchema, StepFailure } from "./errors.js";
import { OperationPhaseSchema, UnitStateSchema, type UnitState } from "./operation-result.js";

// -----------------------------------------------------------------------------
// Event schema
// -----------------------------------------------------------------------------

export const OperationModeSchema = Schema.Literals(["query", "preview", "apply"] as const).annotate(
  {
    identifier: "OperationMode",
    title: "Operation Mode",
    description: "Whether the operation reads state, previews a transition, or applies it.",
  },
);
export type OperationMode = typeof OperationModeSchema.Type;

/**
 * Terminal outcome carried by the settled event: a plan-family outcome, or
 * `completed` for an operation without a plan-family result (a read, an
 * upgrade step sequence, an authentication flow) that finished successfully.
 */
export const SettledOutcomeSchema = Schema.Literals([
  "previewed",
  "applied",
  "no-op",
  "partial",
  "failed",
  "blocked",
  "cancelled",
  "interrupted",
  "completed",
  "pending-human",
  "indeterminate",
] as const).annotate({
  identifier: "SettledOutcome",
  title: "Settled Outcome",
  description: "Terminal outcome of an observed operation.",
});
export type SettledOutcome = typeof SettledOutcomeSchema.Type;

const ProgressUnitSchema = Schema.Literals(["bytes", "files", "items"] as const).annotate({
  identifier: "ProgressUnit",
  title: "Progress Unit",
  description: "Unit of a continuous progress measurement.",
});
export type ProgressUnit = typeof ProgressUnitSchema.Type;

/**
 * Which attempt at a unit's work is in flight, and how many its producer may
 * make. A producer that retries publishes it with every measurement, so an
 * observer can say a unit is on its second of three attempts instead of
 * reporting the same state for longer.
 */
const ProgressAttemptSchema = Schema.Struct({
  n: Schema.Number,
  of: Schema.Number,
}).annotate({
  identifier: "ProgressAttempt",
  title: "Progress Attempt",
  description: "The attempt in flight and the attempt limit its producer works to.",
});
export type ProgressAttempt = typeof ProgressAttemptSchema.Type;

/** Per-operation monotonic order and wall-clock time, on every event. */
const EventBase = {
  seq: Schema.Number,
  atMs: Schema.Number,
};

const OperationStartedEventSchema = Schema.TaggedStruct("OperationStarted", {
  ...EventBase,
  operationId: Schema.String,
  name: Schema.String,
  mode: OperationModeSchema,
}).annotate({ identifier: "OperationStartedEvent" });

const PhaseStartedEventSchema = Schema.TaggedStruct("PhaseStarted", {
  ...EventBase,
  phase: OperationPhaseSchema,
}).annotate({ identifier: "PhaseStartedEvent" });

const UnitStartedEventSchema = Schema.TaggedStruct("UnitStarted", {
  ...EventBase,
  unitId: Schema.String,
  label: Schema.String,
  index: Schema.Number,
  total: Schema.optional(Schema.Number),
  parentUnitId: Schema.optional(Schema.String),
}).annotate({ identifier: "UnitStartedEvent" });

const UnitProgressEventSchema = Schema.TaggedStruct("UnitProgress", {
  ...EventBase,
  unitId: Schema.String,
  done: Schema.Number,
  total: Schema.optional(Schema.Number),
  unit: ProgressUnitSchema,
  attempt: Schema.optional(ProgressAttemptSchema),
}).annotate({ identifier: "UnitProgressEvent" });

/**
 * Why a unit did not settle as planned, as the two facts its producer already
 * carries: the category it chose and the detail sentence it settled with. It
 * is not presentation wording — a consumer words it its own way — and it is
 * present only where a unit failed or was blocked, so an observer watching the
 * stream learns why while the operation is still running instead of waiting
 * for the result document.
 */
const UnitFailureSchema = Schema.Struct({
  category: ErrorCodeSchema,
  detail: Schema.String,
}).annotate({ identifier: "UnitFailure" });

export type UnitFailure = typeof UnitFailureSchema.Type;

const UnitResolvedEventSchema = Schema.TaggedStruct("UnitResolved", {
  ...EventBase,
  unitId: Schema.String,
  label: Schema.String,
  state: Schema.Union([UnitStateSchema, Schema.Literal("completed")]),
  proposal: Schema.optional(ProposedChangeSchema),
  index: Schema.Number,
  total: Schema.optional(Schema.Number),
  failure: Schema.optional(UnitFailureSchema),
}).annotate({ identifier: "UnitResolvedEvent" });

const WaitingEventSchema = Schema.TaggedStruct("Waiting", {
  ...EventBase,
  blockingClass: BlockingClassSchema,
  subject: Schema.String,
  detail: Schema.String,
}).annotate({ identifier: "WaitingEvent" });

const WaitEndedEventSchema = Schema.TaggedStruct("WaitEnded", {
  ...EventBase,
  subject: Schema.String,
}).annotate({ identifier: "WaitEndedEvent" });

const OperationSettledEventSchema = Schema.TaggedStruct("OperationSettled", {
  ...EventBase,
  outcome: SettledOutcomeSchema,
}).annotate({ identifier: "OperationSettledEvent" });

/**
 * The published lifecycle event union. `seq` is strictly increasing within one
 * operation; `atMs` is wall-clock milliseconds. Exactly one `OperationSettled`
 * event ends every operation.
 */
export const OperationEventSchema = Schema.Union([
  OperationStartedEventSchema,
  PhaseStartedEventSchema,
  UnitStartedEventSchema,
  UnitProgressEventSchema,
  UnitResolvedEventSchema,
  WaitingEventSchema,
  WaitEndedEventSchema,
  OperationSettledEventSchema,
]).annotate({
  identifier: "OperationEvent",
  title: "Operation Lifecycle Event",
  description:
    "One typed lifecycle event of a running AXM operation: operation, phase, unit, waiting, or settlement transition.",
});
export type OperationEvent = typeof OperationEventSchema.Type;

/** Fields the service fills in for every event it publishes. */
export type OperationEventInput = (seq: number, atMs: number) => OperationEvent;

// -----------------------------------------------------------------------------
// Service
// -----------------------------------------------------------------------------

export interface OperationLifecycleService {
  readonly operationId: string;
  readonly name: string;
  readonly mode: OperationMode;
  /** Unbounded, invocation-scoped broadcast; subscribe before the operation runs. */
  readonly events: PubSub.PubSub<OperationEvent>;
  /** Publish one event; the service assigns `seq` and `atMs` atomically. */
  readonly publish: (make: OperationEventInput) => Effect.Effect<void>;
  /** Next index for a unit whose caller has no planned index. */
  readonly nextUnitIndex: Effect.Effect<number>;
  /** Publish the terminal event once; later calls are no-ops. */
  readonly settle: (outcome: SettledOutcome) => Effect.Effect<void>;
  /** Whether the terminal event was published. */
  readonly settled: Effect.Effect<boolean>;
  /** Opens when the operation settled and every registered lossless subscriber acknowledged. */
  readonly drained: Latch.Latch;
  /** Hold the drain latch for the lifetime of the subscriber. */
  readonly registerLossless: Effect.Effect<void, never, Scope.Scope>;
}

export class OperationLifecycle extends Context.Service<
  OperationLifecycle,
  OperationLifecycleService
>()("@agentxm/workspace-kernel/operations/operation-events/OperationLifecycle") {}

interface DrainState {
  readonly settled: boolean;
  readonly pending: number;
}

const operationCounter = MutableRef.make(0);

/**
 * Allocate an operation's event stream, sequence counter and drain latch. Settle once after the
 * last unit.
 */
export const makeOperationLifecycle = Effect.fnUntraced(function* (args: {
  readonly name: string;
  readonly mode: OperationMode;
}): Effect.fn.Return<OperationLifecycleService> {
  const events = yield* PubSub.unbounded<OperationEvent>();
  const sequence = yield* Ref.make(0);
  const publication = yield* Semaphore.make(1);
  const unitIndex = yield* Ref.make(0);
  const drain = yield* Ref.make<DrainState>({ settled: false, pending: 0 });
  const drained = yield* Latch.make(false);
  const operationId = `operation-${String(MutableRef.incrementAndGet(operationCounter))}`;

  const openWhenDrained = (state: DrainState): Effect.Effect<void> =>
    state.settled && state.pending === 0 ? Effect.asVoid(drained.open) : Effect.void;

  const publish = Effect.fnUntraced(function* (make: OperationEventInput): Effect.fn.Return<void> {
    const seq = yield* Ref.updateAndGet(sequence, (current) => current + 1);
    const event = make(seq, yield* Clock.currentTimeMillis);
    if (event._tag !== "OperationSettled") {
      yield* PubSub.publish(events, event);
      return;
    }
    // End the stream and account for it together. A signal cannot leave a settled
    // flag without its event. Already queued messages are delivered before the end.
    yield* Effect.uninterruptible(
      Effect.gen(function* () {
        if (!(yield* PubSub.end(events, event))) return;
        const state = yield* Ref.updateAndGet(drain, (state) => ({ ...state, settled: true }));
        yield* openWhenDrained(state);
      }),
    );
  }, publication.withPermit);

  const settle = (outcome: SettledOutcome) =>
    publish((seq, atMs) => ({ _tag: "OperationSettled", seq, atMs, outcome }));

  const registerLossless = Effect.acquireRelease(
    Ref.update(drain, (state) => ({ ...state, pending: state.pending + 1 })),
    () =>
      Ref.updateAndGet(drain, (state) => ({ ...state, pending: state.pending - 1 })).pipe(
        Effect.flatMap(openWhenDrained),
      ),
  );

  return {
    operationId,
    name: args.name,
    mode: args.mode,
    events,
    publish,
    nextUnitIndex: Ref.modify(unitIndex, (current) => [current, current + 1] as const),
    settle,
    settled: Effect.map(Ref.get(drain), (state) => state.settled),
    drained,
    registerLossless,
  } satisfies OperationLifecycleService;
});

// -----------------------------------------------------------------------------
// Producers (no-ops without a broadcast)
// -----------------------------------------------------------------------------

const withLifecycle = <A>(
  onSome: (service: OperationLifecycleService) => Effect.Effect<A>,
  onNone: () => Effect.Effect<A>,
): Effect.Effect<A> =>
  Effect.flatMap(Effect.serviceOption(OperationLifecycle), (service) =>
    Option.isNone(service) ? onNone() : onSome(service.value),
  );

/** Publish one lifecycle event. No-op when no broadcast is provided. */
export const publishOperationEvent = (make: OperationEventInput): Effect.Effect<void> =>
  withLifecycle(
    (service) => service.publish(make),
    () => Effect.void,
  );

/** Announce a phase change to the current lifecycle, if present. */
export const publishPhaseStarted = (phase: typeof OperationPhaseSchema.Type): Effect.Effect<void> =>
  publishOperationEvent((seq, atMs) => ({ _tag: "PhaseStarted", seq, atMs, phase }));

/** Report a blocking condition and its subject when a lifecycle is listening. */
export const publishWaiting = (wait: {
  readonly blockingClass: typeof BlockingClassSchema.Type;
  readonly subject: string;
  readonly detail: string;
}): Effect.Effect<void> =>
  publishOperationEvent((seq, atMs) => ({ _tag: "Waiting", seq, atMs, ...wait }));

/** Close the reported wait for this subject. Without a lifecycle this does nothing. */
export const publishWaitEnded = (subject: string): Effect.Effect<void> =>
  publishOperationEvent((seq, atMs) => ({ _tag: "WaitEnded", seq, atMs, subject }));

/**
 * The unit whose run is in progress, so nested producers (a download inside a
 * step) can attribute continuous progress without threading identifiers.
 */
export class CurrentOperationUnit extends Context.Service<
  CurrentOperationUnit,
  { readonly unitId: string }
>()("@agentxm/workspace-kernel/operations/operation-events/CurrentOperationUnit") {}

/**
 * Publish a continuous measurement for the current unit, and the attempt it
 * belongs to when the producer retries. Producers throttle before calling: a
 * download publishes tens of events, never one per chunk. No-op without a
 * broadcast or without a current unit.
 */
const publishUnitProgress = (progress: {
  readonly done: number;
  readonly total?: number | undefined;
  readonly unit: ProgressUnit;
  readonly attempt?: ProgressAttempt | undefined;
}): Effect.Effect<void> =>
  Effect.flatMap(Effect.serviceOption(CurrentOperationUnit), (unit) =>
    Option.isNone(unit)
      ? Effect.void
      : publishOperationEvent((seq, atMs) => ({
          _tag: "UnitProgress",
          seq,
          atMs,
          unitId: unit.value.unitId,
          done: progress.done,
          ...(progress.total === undefined ? {} : { total: progress.total }),
          unit: progress.unit,
          ...(progress.attempt === undefined ? {} : { attempt: progress.attempt }),
        })),
  );

interface ThrottledProgressState {
  readonly lastNanos: bigint | undefined;
  readonly attempt: ProgressAttempt | undefined;
}

/**
 * Time-gated progress publisher for a producer loop: at most one event per
 * `intervalMs` of elapsed time, plus the final measurement when `done` reaches
 * `total`, plus the first measurement of every new attempt. Keeps continuous
 * measurements to tens of events per unit.
 */
export const makeThrottledUnitProgress = (options: {
  readonly unit: ProgressUnit;
  readonly intervalMs?: number | undefined;
}): Effect.Effect<
  (
    done: number,
    total?: number | undefined,
    attempt?: ProgressAttempt | undefined,
  ) => Effect.Effect<void>
> =>
  Effect.map(
    Ref.make<ThrottledProgressState>({ lastNanos: undefined, attempt: undefined }),
    (last) =>
      Effect.fnUntraced(function* (
        done: number,
        total?: number | undefined,
        attempt?: ProgressAttempt | undefined,
      ): Effect.fn.Return<void> {
        const now = yield* Clock.monotonicTimeNanos;
        const publish = yield* Ref.modify(last, (previous) => {
          // A retry and a final measurement are discrete transitions, even inside the interval.
          const final = total !== undefined && done >= total;
          if (
            !final &&
            attempt?.n === previous.attempt?.n &&
            previous.lastNanos !== undefined &&
            Duration.toMillis(Duration.nanos(now - previous.lastNanos)) <
              (options.intervalMs ?? 100)
          )
            return [false, previous];
          return [true, { lastNanos: now, attempt }];
        });
        if (publish) yield* publishUnitProgress({ done, unit: options.unit, total, attempt });
      }),
  );

export interface ObservedUnit<A = never> {
  readonly id: string;
  readonly label: string;
  /** Planned position; assigned by the service when the caller has none. */
  readonly index?: number | undefined;
  readonly total?: number | undefined;
  readonly parentUnitId?: string | undefined;
  /**
   * The label the unit settles with, read from the value it produced. A unit
   * that exists to resolve a fact reports that fact here, so its settlement
   * names the answer instead of repeating the question. Only a successful
   * exit has a value to read; a failed or interrupted unit settles with the
   * label it started with.
   */
  readonly resolvedLabel?: (value: A) => string;
}

const unitStateForExit = (exit: Exit.Exit<unknown, unknown>): UnitState | "completed" =>
  Exit.isSuccess(exit)
    ? "completed"
    : Cause.hasInterruptsOnly(exit.cause)
      ? "interrupted"
      : "failed";

/**
 * The failure a resolved unit states, where its exit carries a typed one. A
 * defect is an invariant violation with no producer sentence to report, so it
 * states none; the detail is redacted the way every other reported failure
 * text is, before it leaves this process.
 */
const unitFailureForExit = (exit: Exit.Exit<unknown, unknown>): UnitFailure | undefined => {
  if (Exit.isSuccess(exit)) return undefined;
  const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause));
  return error instanceof StepFailure
    ? {
        category: error.category,
        detail: redactCredentialText(error.detail, {
          secrets: collectSensitiveStrings(error.metadata),
        }),
      }
    : undefined;
};

/**
 * Run one unit of work under the lifecycle: `UnitStarted` before, then
 * `UnitResolved` with the state the exit proves (`completed`, `failed`, or
 * `interrupted`) and the label the unit settles with. The unit identity is
 * provided to the run so nested producers can publish progress. No-op wrapper
 * without a broadcast.
 */
export const observeUnit = <A, E, R>(
  unit: ObservedUnit<A>,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  Effect.flatMap(Effect.serviceOption(OperationLifecycle), (service) => {
    if (Option.isNone(service)) return effect;
    const lifecycle = service.value;
    return Effect.gen(function* () {
      const index = unit.index ?? (yield* lifecycle.nextUnitIndex);
      const total = unit.total === undefined ? {} : { total: unit.total };
      return yield* Effect.acquireUseRelease(
        lifecycle.publish((seq, atMs) => ({
          _tag: "UnitStarted",
          seq,
          atMs,
          unitId: unit.id,
          label: unit.label,
          index,
          ...total,
          ...(unit.parentUnitId === undefined ? {} : { parentUnitId: unit.parentUnitId }),
        })),
        () => Effect.provideService(effect, CurrentOperationUnit, { unitId: unit.id }),
        (_, exit) => {
          const failure = unitFailureForExit(exit);
          return lifecycle.publish((seq, atMs) => ({
            _tag: "UnitResolved",
            seq,
            atMs,
            unitId: unit.id,
            label:
              Exit.isSuccess(exit) && unit.resolvedLabel !== undefined
                ? unit.resolvedLabel(exit.value)
                : unit.label,
            state: unitStateForExit(exit),
            index,
            ...total,
            ...(failure === undefined ? {} : { failure }),
          }));
        },
      );
    });
  });

/**
 * Run a unit as a child of the unit currently in progress, so work a step
 * delegates nests under the step that delegated it. Identical to
 * `observeUnit` when no unit is in progress, and when the caller states its
 * own parent that statement wins.
 */
export const observeChildUnit = <A, E, R>(
  unit: ObservedUnit<A>,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  Effect.flatMap(Effect.serviceOption(CurrentOperationUnit), (parent) =>
    observeUnit(
      unit.parentUnitId !== undefined || Option.isNone(parent)
        ? unit
        : { ...unit, parentUnitId: parent.value.unitId },
      effect,
    ),
  );

/** Observe one shared source read. Keep locators and request details out of the unit ID. */
export const observeSourceWork = <A, E, R>(
  label: string,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  Effect.flatMap(Effect.serviceOption(OperationLifecycle), (lifecycle) =>
    Option.isNone(lifecycle)
      ? effect
      : Effect.flatMap(lifecycle.value.nextUnitIndex, (index) =>
          observeChildUnit({ id: `source-work:${String(index)}`, index, label }, effect),
        ),
  );

/** Publish the terminal event once. No-op without a broadcast. */
export const settleOperation = (outcome: SettledOutcome): Effect.Effect<void> =>
  withLifecycle(
    (service) => service.settle(outcome),
    () => Effect.void,
  );

/**
 * Wait until every lossless subscriber has consumed the terminal event.
 * Returns immediately when no broadcast is provided or the operation has not
 * settled, so callers cannot deadlock on an operation that never ends.
 */
export const awaitDrained: Effect.Effect<void> = withLifecycle(
  (service) =>
    Effect.flatMap(service.settled, (settled) => (settled ? service.drained.await : Effect.void)),
  () => Effect.void,
);

// -----------------------------------------------------------------------------
// Subscribers
// -----------------------------------------------------------------------------

/**
 * Subscribe to the broadcast within the current scope. The subscription is
 * created immediately — before this effect returns — so events published
 * afterwards are never missed; the stream ends with the terminal event.
 */
export const lifecycleEvents = (
  service: OperationLifecycleService,
): Effect.Effect<Stream.Stream<OperationEvent>, never, Scope.Scope> =>
  Effect.map(PubSub.subscribe(service.events), (subscription) =>
    Stream.fromSubscription(subscription).pipe(
      Stream.takeUntil((event) => event._tag === "OperationSettled"),
    ),
  );

/**
 * Fork a subscriber that observes every event through settlement and holds
 * the drain latch until it has processed the terminal event. The subscription
 * attaches before this effect returns. Closing its scope also releases the latch.
 */
export const subscribeLossless = Effect.fnUntraced(function* (
  service: OperationLifecycleService,
  observe: (event: OperationEvent) => Effect.Effect<void>,
): Effect.fn.Return<void, never, Scope.Scope> {
  // The parent still owns cleanup if the subscriber is interrupted before it starts.
  const lifetime = yield* Scope.fork(yield* Scope.Scope);
  const stream = yield* service.registerLossless.pipe(
    Effect.andThen(lifecycleEvents(service)),
    Scope.provide(lifetime),
  );
  yield* stream.pipe(Stream.runForEach(observe), Scope.use(lifetime), Effect.forkScoped);
}, Effect.uninterruptible);
