import { expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";
import { makeOperationExtractionBudget } from "./extraction-budget.js";
import {
  BUFFERED_ARCHIVE_RESERVATION_BYTES,
  makeOperationBufferedArchiveBudget,
} from "./buffered-archive-budget.js";

// The real budget is exercised with gated work; no wall-clock scheduling assumption.
for (const kind of ["extraction", "buffered-archive"] as const) {
  const makeRun = () =>
    kind === "extraction"
      ? Effect.map(makeOperationExtractionBudget(1), (budget) => budget.withExtraction)
      : Effect.map(
          makeOperationBufferedArchiveBudget(BUFFERED_ARCHIVE_RESERVATION_BYTES),
          (budget) => budget.withBufferedArchive,
        );

  it.effect(`${kind} returns its permit when cancelled exactly as admission ends`, () =>
    Effect.gen(function* () {
      const run = yield* makeRun();
      let executed = false;
      let ends = 0;
      const victim = yield* Effect.withFiber((fiber) =>
        run(
          Effect.sync(() => {
            executed = true;
          }),
        ).pipe(
          Effect.provideService(CurrentWorkObserver, {
            record: (fact) => {
              if (fact.kind !== `axm.admission.${kind}`) return;
              ends += 1;
              fiber.interruptUnsafe();
            },
            detailSelected: () => false,
          }),
        ),
      ).pipe(Effect.forkChild);
      expect(Exit.hasInterrupts(yield* Fiber.await(victim))).toBe(true);
      expect(executed).toBe(false);
      expect(ends).toBe(1);
      const probe = yield* run(Effect.succeed("available")).pipe(
        Effect.forkChild({ startImmediately: true }),
      );
      expect(probe.pollUnsafe()).toEqual(Exit.succeed("available"));
    }),
  );

  it.effect(`${kind} releases capacity held by a cancelled queued waiter`, () =>
    Effect.gen(function* () {
      const run = yield* makeRun();
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let secondExecuted = false;
      const first = yield* run(
        Deferred.succeed(started, undefined).pipe(Effect.andThen(Deferred.await(release))),
      ).pipe(Effect.forkChild({ startImmediately: true }));
      yield* Deferred.await(started);
      const second = yield* run(
        Effect.sync(() => {
          secondExecuted = true;
        }),
      ).pipe(Effect.forkChild({ startImmediately: true }));
      expect(secondExecuted).toBe(false);
      yield* Fiber.interrupt(second);
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(first);
      expect(secondExecuted).toBe(false);
      // A canceled waiter must not consume capacity and strand later work.
      expect(yield* run(Effect.succeed("available"))).toBe("available");
    }),
  );
}
