/** Per-operation admission for outbound network requests. */

import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as RcMap from "effect/RcMap";
import * as Semaphore from "effect/Semaphore";
import * as Scope from "effect/Scope";
import { observeAdmission } from "./work-observation.js";

interface OperationRequestBudgetService {
  readonly capacity: number;
  readonly withAttempt: <A, E, R>(
    origin: string,
    effect: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E, R>;
}

/**
 * Request admission shared by every outbound request in one CLI operation —
 * Registry reads and downloads and Git transfers — bounded per invocation and
 * per origin.
 */
export class OperationRequestBudget extends ServiceMap.Service<
  OperationRequestBudget,
  OperationRequestBudgetService
>()("@agentxm/host-primitives/request-budget/OperationRequestBudget") {}

/**
 * Limit concurrent requests within the current scope, both globally and per
 * origin. Each limit must be a positive safe integer or the effect dies.
 */
export const makeOperationRequestBudget = (limits: {
  readonly invocation: number;
  readonly origin: number;
}): Effect.Effect<OperationRequestBudgetService, never, Scope.Scope> =>
  Effect.gen(function* () {
    if (
      !Number.isSafeInteger(limits.invocation) ||
      limits.invocation < 1 ||
      !Number.isSafeInteger(limits.origin) ||
      limits.origin < 1
    ) {
      return yield* Effect.die(new Error("Request limits must be positive finite integers"));
    }
    const invocation = yield* Semaphore.make(limits.invocation);
    // Borrow before waiting: the last active request cannot retire an origin
    // while another request for that origin is queued for its permit.
    const origins = yield* RcMap.make({
      lookup: (_origin: string) => Semaphore.make(limits.origin),
    });
    const admitted = <A, E, R>(
      semaphore: Semaphore.Semaphore,
      kind: "axm.admission.request-origin" | "axm.admission.request-invocation",
      capacity: number,
      effect: Effect.Effect<A, E, R>,
    ) =>
      observeAdmission(
        kind,
        (entered) => semaphore.withPermits(1)(Effect.andThen(entered, effect)),
        capacity,
      );
    return {
      capacity: limits.invocation,
      withAttempt: (origin, effect) =>
        // Only the origin borrow belongs to this attempt. Work may use the caller’s Scope.
        Effect.scopedWith((borrow) =>
          Effect.flatMap(Scope.provide(borrow)(RcMap.get(origins, origin)), (originSemaphore) =>
            admitted(
              originSemaphore,
              "axm.admission.request-origin",
              limits.origin,
              admitted(invocation, "axm.admission.request-invocation", limits.invocation, effect),
            ),
          ),
        ),
    } satisfies OperationRequestBudgetService;
  });
