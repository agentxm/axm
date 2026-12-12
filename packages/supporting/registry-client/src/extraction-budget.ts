import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";
import * as ServiceMap from "effect/Context";
import { observeAdmission } from "@agentxm/host-primitives/work-observation";

export interface OperationExtractionBudgetService {
  readonly withExtraction: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
}

/** Shared by archive extractions in one CLI operation. */
export class OperationExtractionBudget extends ServiceMap.Service<
  OperationExtractionBudget,
  OperationExtractionBudgetService
>()("@agentxm/registry-client/extraction-budget/OperationExtractionBudget") {}

/**
 * Limit concurrent archive extractions. A capacity other than a positive safe integer causes
 * a defect.
 *
 * @example
 * ```ts
 * import { makeOperationExtractionBudget } from "@agentxm/registry-client"
 *
 * makeOperationExtractionBudget(2)
 * ```
 */
export const makeOperationExtractionBudget = Effect.fnUntraced(function* (
  capacity: number,
): Effect.fn.Return<OperationExtractionBudgetService> {
  if (!Number.isSafeInteger(capacity) || capacity < 1) {
    return yield* Effect.die(new Error("Extraction capacity must be a positive finite integer"));
  }
  const semaphore = yield* Semaphore.make(capacity);
  return {
    withExtraction: (effect) =>
      observeAdmission(
        "axm.admission.extraction",
        (entered) =>
          semaphore.withPermits(1)(
            Effect.andThen(entered, effect.pipe(Effect.withSpan("axm.archive.extraction"))),
          ),
        capacity,
      ),
  } satisfies OperationExtractionBudgetService;
});
