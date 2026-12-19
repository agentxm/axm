/**
 * Progress state — the pure projection of an operation's lifecycle events.
 *
 * The observer uses successive states for progress lines and samples the
 * latest state for a long operation. Recorded events reproduce the same state
 * independently of terminal width and output mode.
 */

import type {
  BlockingClass,
  OperationEvent,
  OperationMode,
  OperationPhase,
  ProgressAttempt,
  ProgressUnit,
  SettledOutcome,
  UnitFailure,
} from "@agentxm/workspace-kernel/operations";

interface ProgressMeasure {
  readonly done: number;
  readonly total?: number;
  readonly unit: ProgressUnit;
}

export interface ProgressUnitState {
  readonly id: string;
  readonly label: string;
  readonly parentId?: string;
  readonly index: number;
  readonly total?: number;
  readonly status: "running" | Extract<OperationEvent, { _tag: "UnitResolved" }>["state"];
  readonly phase?: OperationPhase;
  readonly measure?: ProgressMeasure;
  /** The attempt in flight, present only while a producer is retrying the unit. */
  readonly attempt?: ProgressAttempt;
  /**
   * Why the unit did not settle as planned, where its producer stated one, so
   * a live row can say why without waiting for the result document.
   */
  readonly failure?: UnitFailure;
}

interface ProgressWait {
  readonly blockingClass: BlockingClass;
  readonly subject: string;
  readonly detail: string;
}

interface ProgressOperation {
  readonly id: string;
  readonly name: string;
  readonly mode: OperationMode;
}

interface ProgressSettlement {
  readonly outcome: SettledOutcome;
}

export interface ProgressState {
  readonly operation?: ProgressOperation;
  readonly phase?: OperationPhase;
  /** Every observed unit in start order, running and settled alike. */
  readonly units: ReadonlyArray<ProgressUnitState>;
  /** Open waits, one per subject. */
  readonly waiting: ReadonlyArray<ProgressWait>;
  readonly settled?: ProgressSettlement;
  /** Sequence number of the last folded event; 0 before any event. */
  readonly lastSeq: number;
}

export const initialProgress: ProgressState = { units: [], waiting: [], lastSeq: 0 };

/** A parent and its active children represent the same work. Count only the leaves. */
export const activeLeaves = (state: ProgressState): ReadonlyArray<ProgressUnitState> => {
  const running = state.units.filter(
    (item) => item.phase === state.phase && item.status === "running",
  );
  const parents = new Set(running.map((item) => item.parentId));
  return running.filter((item) => !parents.has(item.id));
};

/** A single measurement is meaningful only when the item is unambiguous. */
export const activeUnit = (state: ProgressState): ProgressUnitState | undefined => {
  const leaves = activeLeaves(state);
  return leaves.length === 1 ? leaves[0] : undefined;
};

/** At most one prior sample survives, and only until the next lifecycle boundary. */
export interface ActivitySample {
  readonly unit: ProgressUnitState | undefined;
  readonly change: "observed" | "unchanged" | "resumed" | "reminder";
}

export const sampleActivity = (
  state: ProgressState,
  last: ActivitySample | undefined,
  elapsedMs: number,
): ActivitySample | undefined => {
  if (!state.operation || state.waiting.length > 0 || state.settled) return undefined;
  const unit = activeUnit(state);
  const measure = unit?.measure;
  const previous = last?.unit?.measure;
  // A zero marker on retry has its own immediate attempt notice.
  if (unit?.attempt && unit.attempt.n > 1 && measure?.done === 0) return undefined;
  if (last && !measure) {
    if (elapsedMs < 10_000 || last.change === "reminder") return undefined;
    return { unit, change: "reminder" };
  }
  if (measure && previous) {
    if (measure.done === previous.done) {
      if (last?.change === "unchanged" || measure.done === measure.total) return undefined;
      return { unit, change: "unchanged" };
    }
    if (last?.change === "unchanged" && measure.done > previous.done)
      return { unit, change: "resumed" };
  }
  return { unit, change: "observed" };
};

export const continuesMeasurement = (
  prior: ProgressUnitState | undefined,
  event: Extract<OperationEvent, { _tag: "UnitProgress" }>,
): boolean =>
  prior?.measure !== undefined &&
  event.unit === prior.measure.unit &&
  event.total === prior.measure.total &&
  event.attempt?.n === prior.attempt?.n &&
  event.attempt?.of === prior.attempt?.of &&
  event.done >= prior.measure.done;

const replaceUnit = (
  units: ReadonlyArray<ProgressUnitState>,
  id: string,
  update: (unit: ProgressUnitState) => ProgressUnitState,
): ReadonlyArray<ProgressUnitState> => units.map((unit) => (unit.id === id ? update(unit) : unit));

/** Fold one event into the state. UnitStarted and UnitResolved admit unknown units. */
export const reduceProgress = (state: ProgressState, event: OperationEvent): ProgressState => {
  const lastSeq = Math.max(state.lastSeq, event.seq);
  switch (event._tag) {
    case "OperationStarted":
      return {
        ...state,
        lastSeq,
        operation: {
          id: event.operationId,
          name: event.name,
          mode: event.mode,
        },
      };
    case "PhaseStarted":
      return { ...state, lastSeq, phase: event.phase };
    case "UnitStarted": {
      const unit: ProgressUnitState = {
        id: event.unitId,
        label: event.label,
        ...(event.parentUnitId === undefined ? {} : { parentId: event.parentUnitId }),
        index: event.index,
        ...(event.total === undefined ? {} : { total: event.total }),
        status: "running",
        ...(state.phase === undefined ? {} : { phase: state.phase }),
      };
      const known = state.units.some((candidate) => candidate.id === event.unitId);
      return {
        ...state,
        lastSeq,
        units: known ? replaceUnit(state.units, event.unitId, () => unit) : [...state.units, unit],
      };
    }
    case "UnitProgress":
      return {
        ...state,
        lastSeq,
        // The event states the attempt it measured, so an event without one
        // leaves the unit on no attempt rather than on a stale earlier one.
        units: replaceUnit(state.units, event.unitId, ({ attempt: _replaced, ...unit }) => ({
          ...unit,
          measure: {
            done: event.done,
            ...(event.total === undefined ? {} : { total: event.total }),
            unit: event.unit,
          },
          ...(event.attempt === undefined ? {} : { attempt: event.attempt }),
        })),
      };
    case "UnitResolved": {
      const known = state.units.some((candidate) => candidate.id === event.unitId);
      const resolved = (unit: ProgressUnitState): ProgressUnitState => ({
        ...unit,
        label: event.label,
        status: event.state,
        ...(event.failure === undefined ? {} : { failure: event.failure }),
      });
      return {
        ...state,
        lastSeq,
        units: known
          ? replaceUnit(state.units, event.unitId, resolved)
          : [
              ...state.units,
              resolved({
                id: event.unitId,
                label: event.label,
                index: event.index,
                ...(event.total === undefined ? {} : { total: event.total }),
                status: "running",
                ...(state.phase === undefined ? {} : { phase: state.phase }),
              }),
            ],
      };
    }
    case "Waiting":
      return {
        ...state,
        lastSeq,
        waiting: [
          ...state.waiting.filter((wait) => wait.subject !== event.subject),
          {
            blockingClass: event.blockingClass,
            subject: event.subject,
            detail: event.detail,
          },
        ],
      };
    case "WaitEnded":
      return {
        ...state,
        lastSeq,
        waiting: state.waiting.filter((wait) => wait.subject !== event.subject),
      };
    case "OperationSettled":
      return { ...state, lastSeq, settled: { outcome: event.outcome } };
  }
};
