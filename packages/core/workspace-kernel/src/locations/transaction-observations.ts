/** One admission owns all reusable native evidence until settlement or rollback. */
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";

interface TransactionObservations {
  readonly admission: object;
  readonly release: Set<() => void>;
  active: boolean;
}
const CurrentObservations = Context.Reference<TransactionObservations | undefined>(
  "@agentxm/workspace-kernel/locations/TransactionObservations",
  { defaultValue: () => undefined },
);

/**
 * Share observations within one admission and release them on every exit, preserving the body's
 * errors and service requirements.
 */
export const withTransactionObservations = <A, E, R>(
  admission: object,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const inherited = yield* CurrentObservations;
    if (inherited?.active && inherited.admission === admission) return yield* body;
    const owner: TransactionObservations = { admission, release: new Set(), active: true };
    return yield* body.pipe(
      Effect.provideService(CurrentObservations, owner),
      Effect.ensuring(
        Effect.sync(() => {
          owner.active = false;
          for (const clear of owner.release) clear();
          owner.release.clear();
        }),
      ),
    );
  });

/** A reader owns a typed table, allocated only for its first demand in this transaction. */
export const makeTransactionObservationTable = <A>(make: () => A) => {
  const tables = new WeakMap<TransactionObservations, A>();
  return Effect.map(CurrentObservations, (owner) => {
    if (!owner?.active) return undefined;
    const existing = tables.get(owner);
    if (existing !== undefined) return existing;
    const table = make();
    tables.set(owner, table);
    owner.release.add(() => tables.delete(owner));
    return table;
  });
};
