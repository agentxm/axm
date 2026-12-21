import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Result from "effect/Result";
import * as Scope from "effect/Scope";

import {
  MAX_ACQUIRED_TREE_BYTES,
  MAX_OPERATION_SCRATCH_BYTES,
  makeOperationScratchBudget,
} from "./index.js";

describe("Operation scratch budget", () => {
  it("declares finite positive source and operation limits", () => {
    expect(MAX_ACQUIRED_TREE_BYTES).toBeGreaterThan(0);
    expect(MAX_OPERATION_SCRATCH_BYTES).toBeGreaterThan(MAX_ACQUIRED_TREE_BYTES);
    expect(Number.isSafeInteger(MAX_OPERATION_SCRATCH_BYTES)).toBe(true);
  });

  it.effect(
    "waits for unsettled capacity, refuses retained excess, and releases closed reservations",
    () =>
      Effect.gen(function* () {
        const budget = yield* makeOperationScratchBudget(10);
        const parent = yield* Scope.Scope;
        const firstScope = yield* Scope.fork(parent);
        const first = yield* budget.reserve(7).pipe(Effect.provideService(Scope.Scope, firstScope));

        const waiting = yield* budget.reserve(4).pipe(Effect.forkChild);
        yield* first.settle(3);
        const second = yield* Fiber.join(waiting);
        yield* second.settle(4);

        const denied = yield* Effect.result(budget.reserve(4));
        expect(Result.isFailure(denied)).toBe(true);
        if (Result.isFailure(denied))
          expect(denied.failure._tag).toBe("OperationScratchLimitExceeded");

        yield* Scope.close(firstScope, Exit.void);
        yield* budget.reserve(6);
      }).pipe(Effect.scoped),
  );

  it.effect("releases a reservation when acquisition is interrupted", () =>
    Effect.gen(function* () {
      const budget = yield* makeOperationScratchBudget(7);
      const reserved = yield* Deferred.make<void>();
      const acquiring = yield* Effect.scoped(
        Effect.gen(function* () {
          yield* budget.reserve(7);
          yield* Deferred.succeed(reserved, undefined);
          return yield* Effect.never;
        }),
      ).pipe(Effect.forkChild);
      yield* Deferred.await(reserved);

      const waitingReserve = yield* budget.reserve(7).pipe(Effect.forkChild);
      yield* Fiber.interrupt(acquiring);
      yield* Fiber.join(waitingReserve);
    }).pipe(Effect.scoped),
  );
});
