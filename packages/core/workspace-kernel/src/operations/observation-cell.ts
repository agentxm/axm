import { annotateWork } from "@agentxm/host-primitives/work-observation";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Duration from "effect/Duration";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
type SelectedValues = (source?: string) => { readonly lifetime: object } | undefined;

/** The execution owner supplies this narrow lifetime to physical reader adapters. */
interface ObservationScope {
  /** Present only when this read port observes a selected physical workspace. */
  readonly physicalSource?: {
    readonly workspace: object;
    /** The same native workspace port admits pure input values while publishing. */
    readonly explicitValues?: SelectedValues;
    readonly fileSystem: FileSystem.FileSystem;
    readonly settingsPath: string;
    readonly lockPath: string;
  };
  readonly observations: boolean;
  readonly fileSystem: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly isActive: () => boolean;
  readonly successor?: () =>
    | {
        readonly phase: ObservationScope;
        readonly run: <A, E, R>(body: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
      }
    | undefined;
  readonly onRetire: (release: () => void) => void;
}

export const CurrentObservationScope = Context.Reference<ObservationScope | undefined>(
  "@agentxm/workspace-kernel/operations/observation-cell/CurrentObservationScope",
  { defaultValue: () => undefined },
);

/** Diagnostic state follows one awaiter into a newly started Effect.cached source. */
const CurrentWorkspaceReadRequest = Context.Reference<{ executed: boolean } | undefined>(
  "@agentxm/workspace-kernel/operations/observation-cell/CurrentWorkspaceReadRequest",
  { defaultValue: () => undefined },
);

/** The owner supplies exact input identity and controls ownership of returned values. */
export const makeReadCellTable = <A, E, Key = string>(cache: "exits" | "successes" = "exits") => {
  let open = true;
  const cells = new Map<Key, { value: Effect.Effect<A, E>; completed: () => boolean }>();
  const read = <R>(key: Key, body: Effect.Effect<A, E, R>) =>
    Effect.gen(function* () {
      if (!open) return yield* body;
      let cell = cells.get(key);
      let outcome: "miss" | "hit" | "coalesced" = "miss";
      if (cell === undefined) {
        const context = yield* Effect.context<R>();
        let completed = false;
        let generation = 0;
        const load = Effect.gen(function* () {
          const request = yield* CurrentWorkspaceReadRequest;
          if (request !== undefined) request.executed = true;
          const current = ++generation;
          completed = false;
          return yield* annotateWork({
            "axm.cache.outcome": "miss",
            "axm.work.executed": 1,
          }).pipe(
            Effect.andThen(Effect.provideContext(body, context)),
            Effect.onExit((exit) =>
              Effect.sync(() => {
                if (generation === current) completed = !Exit.hasInterrupts(exit);
              }),
            ),
          );
        });
        const value = yield* cache === "successes"
          ? Effect.cachedWithTTL(load, (exit) =>
              Exit.isSuccess(exit) ? Duration.infinity : Duration.zero,
            )
          : Effect.cached(load);
        if (!open) return yield* body;
        cell = cells.get(key);
        if (cell === undefined) {
          cell = { value, completed: () => completed };
          cells.set(key, cell);
        } else outcome = cell.completed() ? "hit" : "coalesced";
      } else outcome = cell.completed() ? "hit" : "coalesced";
      const request = { executed: false };
      yield* annotateWork({
        "axm.cache.outcome": outcome,
        "axm.work.executed": 0,
        "axm.work.reused-count": 0,
      });
      return yield* cell.value.pipe(
        Effect.provideService(CurrentWorkspaceReadRequest, request),
        Effect.onExit((exit) =>
          Exit.hasInterrupts(exit) || request.executed
            ? Effect.void
            : annotateWork({ "axm.work.reused-count": 1 }),
        ),
      );
    });
  return {
    read,
    existing: (key: Key) => cells.get(key)?.value,
    clear: () => cells.clear(),
    close: () => {
      open = false;
      cells.clear();
    },
  };
};

const compatibleObservationPhase = (mode: "observations" | "documents" = "observations") =>
  Effect.gen(function* () {
    const phase = yield* CurrentObservationScope;
    if (!phase || (mode === "observations" && !phase.observations)) return undefined;
    const fs = Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem));
    const path = Option.getOrUndefined(yield* Effect.serviceOption(Path.Path));
    if (
      (fs !== undefined && fs !== phase.fileSystem) ||
      (path !== undefined && path !== phase.path)
    )
      return undefined;
    return phase.isActive() ? { phase } : phase.successor?.();
  });

/** Check whether the current read can share a compatible observation phase. */
export const hasWorkspaceObservation = Effect.map(
  compatibleObservationPhase(),
  (phase) => phase !== undefined,
);

/** A deferred read of retained bytes may share the active segment's result until it retires. */
export const retainWorkspaceRead = <A, E, R>(
  select: Effect.Effect<Effect.Effect<A, E>, never, R>,
  retained: Effect.Effect<A, E>,
) =>
  Effect.gen(function* () {
    const selection = yield* compatibleObservationPhase();
    if (selection === undefined) return retained;
    const shared = yield* select;
    return Effect.suspend(() => (selection.phase.isActive() ? shared : retained));
  });

/** Explicit syntax inputs need no physical observation capability. */
export const hasWorkspaceDocumentObservation = Effect.map(
  compatibleObservationPhase("documents"),
  (phase) => phase !== undefined,
);

/** An owner has one typed table per compatible phase, created upon first demand. */
export const makeWorkspaceObservation = <A, E, Key = string>(
  mode: "observations" | "documents" = "observations",
) => {
  const tables = new WeakMap<ObservationScope, ReturnType<typeof makeReadCellTable<A, E, Key>>>();
  const read = <R>(key: Key, body: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.gen(function* () {
      const selection = yield* compatibleObservationPhase(mode);
      if (selection === undefined) {
        yield* annotateWork({
          "axm.cache.outcome": "bypass",
          "axm.work.executed": 1,
          "axm.work.reused-count": 0,
        });
        return yield* body;
      }
      if ("run" in selection) return yield* selection.run(read(key, body));
      const { phase } = selection;
      let table = tables.get(phase);
      if (table === undefined) {
        const fresh = makeReadCellTable<A, E, Key>();
        tables.set(phase, fresh);
        phase.onRetire(() => {
          fresh.clear();
          tables.delete(phase);
        });
        table = fresh;
      }
      return yield* table.read(key, body);
    });
  return read;
};

/** The executor can carry deterministic values across a live read. It grants no read capability. */
export const LiveWorkspaceValues = Context.Reference<
  | {
      readonly owner: SelectedValues;
      readonly fileSystem: FileSystem.FileSystem;
      readonly path: Path.Path;
    }
  | undefined
>("@agentxm/workspace-kernel/operations/LiveWorkspaceValues", { defaultValue: () => undefined });

const liveValueOwner = Effect.gen(function* () {
  const owner = yield* LiveWorkspaceValues;
  if (!owner || (yield* CurrentObservationScope) !== undefined) return undefined;
  const fs = Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem));
  const path = Option.getOrUndefined(yield* Effect.serviceOption(Path.Path));
  return fs === owner.fileSystem && path === owner.path ? owner.owner : undefined;
});

type SelectedValue<A, E> = {
  readonly input: string;
  readonly result: Effect.Effect<A, E>;
  sources: number;
};
type ContentResults<A, E> = WeakMap<object, Map<string, SelectedValue<A, E>>>;
type ValueMode = "selected-live-input" | "selected-content";

/** A deterministic decision can reuse the last successful value of its explicit input.
 * A selected native path gives that file its own slot until the execution closes.
 * The caller must independently select the bytes and grammar. */
const makeValueReader = <A, E>(mode: ValueMode | undefined, content: ContentResults<A, E>) => {
  const latest = new WeakMap<object, SelectedValue<A, E>>();
  const read = (
    input: string,
    calculate: Effect.Effect<A, E>,
    source?: string,
  ): Effect.Effect<A, E> =>
    Effect.gen(function* () {
      const selection = yield* compatibleObservationPhase("documents");
      if (selection && "run" in selection)
        return yield* selection.run(read(input, calculate, source));
      const slot =
        mode === undefined
          ? undefined
          : (selection ? selection.phase.physicalSource?.explicitValues : yield* liveValueOwner)?.(
              source,
            );
      const owner = mode === undefined ? selection?.phase.physicalSource?.workspace : slot;
      if (owner === undefined) return yield* calculate;
      const previous = latest.get(owner);
      if (previous?.input === input) return yield* previous.result;
      const result = yield* Effect.cachedWithTTL(calculate, (exit) =>
        Exit.isSuccess(exit) ? Duration.infinity : Duration.zero,
      );
      let value: SelectedValue<A, E> = { input, result, sources: 0 };
      if (mode === "selected-content" && slot !== undefined) {
        // A content calculation depends only on its selected input. Distinct files
        // independently select their bytes and can hold the same answer.
        // Once no file selects a text, its slot no longer retains the old input.
        let inputs = content.get(slot.lifetime);
        if (inputs === undefined) {
          inputs = new Map();
          content.set(slot.lifetime, inputs);
        }
        const prior = latest.get(slot);
        if (prior && --prior.sources === 0) inputs.delete(prior.input);
        const existing = inputs.get(input);
        if (existing) value = existing;
        else inputs.set(input, value);
        value.sources++;
      }
      latest.set(owner, value);
      return yield* value.result;
    });
  return read;
};

/** A private computation whose caller supplies the work for its selected input. */
export const makeWorkspaceValueObservation = <A, E = never>(mode?: ValueMode) =>
  makeValueReader<A, E>(mode, new WeakMap());

/** Independent selections of one deterministic calculation can share equal inputs.
 * Each reader retains only its current selection per source in this execution. */
export const makeWorkspaceContentCalculation = <A, E>(
  calculate: (input: string) => Effect.Effect<A, E>,
) => {
  const results: ContentResults<A, E> = new WeakMap();
  return {
    reader: () => {
      const selected = makeValueReader("selected-content", results);
      return (input: string, source?: string) => selected(input, calculate(input), source);
    },
  };
};

/** Identity of caller-owned objects that affect a domain reader's inputs. */
export const observationInputIdentity = (() => {
  const identities = new WeakMap<object, number>();
  let next = 0;
  return (value: object | undefined) => {
    if (value === undefined) return undefined;
    let identity = identities.get(value);
    if (identity === undefined) {
      identity = ++next;
      identities.set(value, identity);
    }
    return identity;
  };
})();
