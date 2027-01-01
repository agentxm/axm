import { describe, expect, it } from "@effect/vitest";
import * as TestClock from "effect/testing/TestClock";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Ref from "effect/Ref";

import { makeOperationRequestBudget } from "./index.js";
import { CurrentWorkObserver } from "./work-observation.js";

describe("OperationRequestBudget", () => {
  it.effect("leaves the caller’s scoped resources alive after returning the origin permit", () =>
    Effect.gen(function* () {
      const budget = yield* makeOperationRequestBudget({ invocation: 1, origin: 1 });
      const released = yield* Ref.make(false);
      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* budget.withAttempt(
            "https://registry.example.test",
            Effect.addFinalizer(() => Ref.set(released, true)),
          );
          expect(yield* Ref.get(released)).toBe(false);
        }),
      );
      expect(yield* Ref.get(released)).toBe(true);
    }),
  );
  for (const boundary of ["origin", "invocation"] as const) {
    it.effect(`keeps queued work admissible when cancelled at ${boundary} acquisition`, () =>
      Effect.gen(function* () {
        const budget = yield* makeOperationRequestBudget({
          invocation: 1,
          origin: boundary === "origin" ? 1 : 3,
        });
        const started = yield* Deferred.make<void>();
        const release = yield* Deferred.make<void>();
        const origin = "https://registry.example.test";
        const holder = yield* budget
          .withAttempt(
            origin,
            Deferred.succeed(started, undefined).pipe(Effect.andThen(Deferred.await(release))),
          )
          .pipe(Effect.forkChild({ startImmediately: true }));
        yield* Deferred.await(started);
        let executed = false;
        let ends = 0;
        const victim = yield* Effect.withFiber((fiber) =>
          budget
            .withAttempt(
              origin,
              Effect.sync(() => {
                executed = true;
              }),
            )
            .pipe(
              Effect.provideService(CurrentWorkObserver, {
                record: (fact) => {
                  if (fact.kind !== `axm.admission.request-${boundary}`) return;
                  ends += 1;
                  fiber.interruptUnsafe();
                },
                detailSelected: () => false,
              }),
            ),
        ).pipe(Effect.forkChild({ startImmediately: true }));
        // Keep the same RcMap origin entry borrowed while the victim is cancelled.
        const probe = yield* budget
          .withAttempt(origin, Effect.succeed("available"))
          .pipe(Effect.timeout("1 second"), Effect.forkChild({ startImmediately: true }));
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(holder);
        expect(Exit.hasInterrupts(yield* Fiber.await(victim))).toBe(true);
        expect(executed).toBe(false);
        expect(ends).toBe(1);
        yield* TestClock.adjust("1 second");
        expect(yield* Fiber.await(probe)).toEqual(Exit.succeed("available"));
      }),
    );
  }
  it.effect("shares invocation capacity across origins without blocking on a busy origin", () =>
    Effect.gen(function* () {
      const budget = yield* makeOperationRequestBudget({ invocation: 2, origin: 1 });
      const releaseFirst = yield* Deferred.make<void>();
      const releaseSecond = yield* Deferred.make<void>();
      const started: string[] = [];
      const submit = (origin: string, name: string, work = Effect.void) =>
        budget
          .withAttempt(origin, Effect.sync(() => started.push(name)).pipe(Effect.andThen(work)))
          .pipe(Effect.forkChild({ startImmediately: true }));

      const first = yield* submit("https://one.test", "first", Deferred.await(releaseFirst));
      const sameOrigin = yield* submit("https://one.test", "same origin");
      const second = yield* submit("https://two.test", "second", Deferred.await(releaseSecond));
      const third = yield* submit("https://three.test", "third");
      expect(started).toEqual(["first", "second"]);

      yield* Deferred.succeed(releaseSecond, undefined);
      yield* Fiber.join(second);
      yield* Fiber.join(third);
      expect(started).toEqual(["first", "second", "third"]);

      yield* Deferred.succeed(releaseFirst, undefined);
      yield* Fiber.join(first);
      yield* Fiber.join(sameOrigin);
      expect(started).toEqual(["first", "second", "third", "same origin"]);
    }),
  );
});
