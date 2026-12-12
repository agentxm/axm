/** Observe admission to the existing synchronized ledger, without replacing its lock. */
import { observeAdmission } from "@agentxm/host-primitives/work-observation";
import * as Effect from "effect/Effect";
import * as SynchronizedRef from "effect/SynchronizedRef";
import type { TransactionLedger } from "./ledger.js";

export const updateTransactionLedger = <E, R>(
  ledger: SynchronizedRef.SynchronizedRef<TransactionLedger>,
  update: (current: TransactionLedger) => Effect.Effect<TransactionLedger, E, R>,
): Effect.Effect<void, E, R> =>
  observeAdmission("axm.admission.transaction-ledger", (entered) =>
    SynchronizedRef.updateEffect(ledger, (current) =>
      entered.pipe(Effect.andThen(Effect.suspend(() => update(current)))),
    ),
  );

/** One admission that commits the returned ledger and yields the separate result. */
export const modifyTransactionLedger = <A, E, R>(
  ledger: SynchronizedRef.SynchronizedRef<TransactionLedger>,
  modify: (current: TransactionLedger) => Effect.Effect<readonly [A, TransactionLedger], E, R>,
): Effect.Effect<A, E, R> =>
  observeAdmission("axm.admission.transaction-ledger", (entered) =>
    SynchronizedRef.modifyEffect(ledger, (current) =>
      entered.pipe(Effect.andThen(Effect.suspend(() => modify(current)))),
    ),
  );
