/**
 * Operation journal — the invocation-scoped record of a plan-family
 * operation's progress.
 *
 * The executor writes the frozen candidate's facts at planning,
 * records each phase transition, and records per-unit start and completion
 * facts as execution reaches them — settlement is recorded before the next
 * interruptible boundary. When an external termination request interrupts the
 * invocation, the lifecycle wrapper reads this journal to resolve the
 * interruption truthfully: which units settled, which were in flight, which
 * were never attempted, and what the durable-state disposition of each is.
 * The journal is invocation-local; nothing here persists past the process.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Context from "effect/Context";

import type { CompletedJobStep, OperationPresentation, PlanRiskCondition } from "./plan.js";
import type { ReleaseAgeOperationEvidence } from "./evidence.js";
import type { OperationPrecondition } from "./plan.js";
import type { OperationAtomicity, OperationPhase, UnitResult } from "./operation-result.js";

export interface OperationJournalState {
  /** Bounded timing facts only; no unit names or descriptions leave the journal. */
  readonly startedAtNanos?: bigint;
  readonly transitions?: ReadonlyArray<{
    readonly phase: OperationPhase;
    readonly elapsedMs: number;
  }>;
  readonly name: string;
  readonly description: Option.Option<string>;
  readonly mode: "preview" | "apply";
  readonly candidateId?: string;
  readonly atomicity: OperationAtomicity;
  readonly presentation?: OperationPresentation;
  readonly releaseAge?: ReleaseAgeOperationEvidence;
  readonly preconditions?: ReadonlyArray<OperationPrecondition>;
  readonly riskConditions?: ReadonlyArray<PlanRiskCondition>;
  /** Units of the frozen candidate, in planned states. */
  readonly plannedUnits: ReadonlyArray<UnitResult<unknown>>;
  /** The lifecycle phase the invocation had reached when last recorded. */
  readonly phase: OperationPhase;
  /** Ids of units whose run began, in start order. */
  readonly startedUnitIds: ReadonlyArray<string>;
  /**
   * Completed steps, recorded the moment each unit finished — before any
   * interruptible boundary — in execution order. A started unit missing here
   * is in flight: its durable effects are restored by the closure's rollback
   * or unknown, never "not attempted".
   */
  readonly completedSteps: ReadonlyArray<CompletedJobStep<unknown>>;
  /** True while the apply runs inside a restoring (closure-atomic) guard. */
  readonly restoresOnFailure: boolean;
}

export interface OperationJournalService {
  readonly ref: Ref.Ref<Option.Option<OperationJournalState>>;
}

export class OperationJournal extends Context.Service<OperationJournal, OperationJournalService>()(
  "@agentxm/workspace-kernel/operations/operation-journal/OperationJournal",
) {}

/** Record the operation's frozen facts. */
export const recordOperationJournal = Effect.fnUntraced(function* (
  state: OperationJournalState,
): Effect.fn.Return<void, never, OperationJournal> {
  const service = yield* OperationJournal;
  const startedAtNanos = yield* Clock.monotonicTimeNanos;
  yield* Ref.set(
    service.ref,
    Option.some({
      ...state,
      startedAtNanos,
      transitions: [{ phase: state.phase, elapsedMs: 0 }],
    }),
  );
});

/** Merge updates onto the recorded state. No-op when nothing was recorded yet. */
const updateOperationJournal = (
  update: (state: OperationJournalState) => OperationJournalState,
): Effect.Effect<void, never, OperationJournal> =>
  Effect.flatMap(OperationJournal, (service) => Ref.update(service.ref, Option.map(update)));

/** Whole elapsed milliseconds for phase history, including the terminal diagnostic. */
export const journalElapsedMillis = (state: OperationJournalState | undefined, now: bigint) =>
  Math.floor(Duration.toMillis(Duration.nanos(now - (state?.startedAtNanos ?? now))));

/** Record the lifecycle phase the invocation has entered. */
export const recordJournalPhase = Effect.fnUntraced(function* (
  phase: OperationPhase,
): Effect.fn.Return<void, never, OperationJournal> {
  const now = yield* Clock.monotonicTimeNanos;
  yield* updateOperationJournal((state) => ({
    ...state,
    phase,
    transitions: [
      ...(state.transitions ?? []),
      { phase, elapsedMs: journalElapsedMillis(state, now) },
    ].slice(-15),
  }));
});

/** Record that a unit's run began. */
export const appendStartedUnit = (unitId: string): Effect.Effect<void, never, OperationJournal> =>
  updateOperationJournal((state) => ({
    ...state,
    startedUnitIds: [...state.startedUnitIds, unitId],
  }));

/** Record one unit's settlement fact. */
export const appendCompletedStep = (
  step: CompletedJobStep<unknown>,
): Effect.Effect<void, never, OperationJournal> =>
  updateOperationJournal((state) => ({
    ...state,
    completedSteps: [...state.completedSteps, step],
  }));

/** Read the current journal state, or None before the operation has recorded its first state. */
export const getOperationJournal: Effect.Effect<
  Option.Option<OperationJournalState>,
  never,
  OperationJournal
> = Effect.flatMap(OperationJournal, (service) => Ref.get(service.ref));

/** Allocate an independent journal with no recorded operation. */
export const makeOperationJournal: Effect.Effect<OperationJournalService> = Ref.make(
  Option.none<OperationJournalState>(),
).pipe(Effect.map((ref) => ({ ref })));
