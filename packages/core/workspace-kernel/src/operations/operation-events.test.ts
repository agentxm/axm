import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";

import {
  OperationLifecycle,
  lifecycleEvents,
  makeOperationLifecycle,
  makeThrottledUnitProgress,
  observeUnit,
  settleOperation,
  subscribeLossless,
  type OperationEvent,
} from "./operation-events.js";

describe("operation lifecycle events", () => {
  it.effect(
    "keeps every event for a lagging lossless subscriber and drains only after its ack",
    () =>
      Effect.gen(function* () {
        const lifecycle = yield* makeOperationLifecycle({ name: "Sync workspace", mode: "apply" });
        const release = yield* Deferred.make<void>();
        const observed: Array<OperationEvent> = [];
        // The subscriber blocks on its first event; the publisher must not.
        yield* subscribeLossless(lifecycle, (event) =>
          Effect.gen(function* () {
            if (observed.length === 0) yield* Deferred.await(release);
            observed.push(event);
          }),
        );

        const publisher = Effect.forEach(
          Array.from({ length: 50 }, (_, index) => index),
          (index) =>
            lifecycle.publish((seq, atMs) => ({
              _tag: "UnitStarted",
              seq,
              atMs,
              unitId: `unit-${String(index)}`,
              label: `unit ${String(index)}`,
              index,
              total: 50,
            })),
          { discard: true },
        ).pipe(
          Effect.andThen(lifecycle.settle("applied")),
          Effect.provideService(OperationLifecycle, lifecycle),
        );
        const publishing = yield* Effect.forkChild(publisher);
        yield* Fiber.join(publishing);

        expect(yield* lifecycle.settled).toBe(true);
        expect(lifecycle.drained.isOpen()).toBe(false);
        expect(observed).toHaveLength(0);

        yield* Deferred.succeed(release, undefined);
        yield* lifecycle.drained.await;

        expect(observed).toHaveLength(51);
        expect(observed.map((event) => event.seq)).toEqual(
          Array.from({ length: 51 }, (_, index) => index + 1),
        );
        expect(observed.at(-1)?._tag).toBe("OperationSettled");
      }).pipe(Effect.scoped),
  );

  it.effect("releases a subscription even when its scope closes before the worker starts", () =>
    Effect.gen(function* () {
      const lifecycle = yield* makeOperationLifecycle({ name: "Sync workspace", mode: "apply" });
      yield* Effect.scoped(subscribeLossless(lifecycle, () => Effect.never));
      yield* lifecycle.settle("interrupted");
      expect(lifecycle.drained.isOpen()).toBe(true);
    }),
  );

  it.effect(
    "finishes an interrupted unit before settlement and closes the broadcast exactly once",
    () =>
      Effect.gen(function* () {
        const lifecycle = yield* makeOperationLifecycle({ name: "Install", mode: "apply" });
        const observed: Array<OperationEvent> = [];
        yield* subscribeLossless(lifecycle, (event) =>
          Effect.sync(() => void observed.push(event)),
        );
        const started = yield* Deferred.make<void>();
        const worker = yield* observeUnit(
          { id: "archive", label: "archive" },
          Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
        ).pipe(Effect.provideService(OperationLifecycle, lifecycle), Effect.forkChild);
        yield* Deferred.await(started);
        yield* Fiber.interrupt(worker);
        yield* lifecycle.settle("interrupted");
        yield* lifecycle.drained.await;

        expect(observed).toMatchObject([
          { _tag: "UnitStarted", unitId: "archive" },
          { _tag: "UnitResolved", unitId: "archive", state: "interrupted" },
          { _tag: "OperationSettled", outcome: "interrupted" },
        ]);
        const late = yield* lifecycleEvents(lifecycle);
        yield* lifecycle.publish((seq, atMs) => ({
          _tag: "PhaseStarted",
          seq,
          atMs,
          phase: "apply",
        }));
        yield* lifecycle.settle("completed");
        expect(yield* Stream.runCollect(late)).toEqual([observed.at(-1)]);
      }),
  );

  it.effect("settles exactly once", () =>
    Effect.gen(function* () {
      const lifecycle = yield* makeOperationLifecycle({ name: "Upgrade", mode: "apply" });
      const observed: Array<OperationEvent> = [];
      yield* subscribeLossless(lifecycle, (event) => Effect.sync(() => void observed.push(event)));
      yield* lifecycle.settle("completed");
      yield* lifecycle.settle("failed");
      yield* settleOperation("interrupted").pipe(
        Effect.provideService(OperationLifecycle, lifecycle),
      );
      yield* lifecycle.drained.await;
      expect(observed).toHaveLength(1);
      expect(observed[0]).toMatchObject({ _tag: "OperationSettled", outcome: "completed" });
    }).pipe(Effect.scoped),
  );
  it.effect("throttles continuous progress by elapsed time, even if the wall clock regresses", () =>
    Effect.gen(function* () {
      const lifecycle = yield* makeOperationLifecycle({ name: "Install", mode: "apply" });
      const observed: Array<OperationEvent> = [];
      yield* subscribeLossless(lifecycle, (event) => Effect.sync(() => void observed.push(event)));
      yield* observeUnit(
        { id: "archive", label: "archive" },
        Effect.gen(function* () {
          const report = yield* makeThrottledUnitProgress({ unit: "bytes", intervalMs: 100 });
          yield* TestClock.setTime(1_000);
          yield* report(0, 1_000);
          yield* TestClock.setTime(0);
          yield* TestClock.adjust(99);
          yield* report(499, 1_000);
          yield* TestClock.adjust(1);
          yield* report(500, 1_000);
          yield* report(1_000, 1_000);
        }),
      ).pipe(Effect.provideService(OperationLifecycle, lifecycle));
      yield* lifecycle.settle("applied");
      yield* lifecycle.drained.await;

      expect(observed.find((event) => event._tag === "UnitResolved")).toMatchObject({
        unitId: "archive",
        state: "completed",
      });
      const progress = observed.filter((event) => event._tag === "UnitProgress");
      expect(progress).toMatchObject([
        { unitId: "archive", done: 0, total: 1_000, atMs: 1_000 },
        { unitId: "archive", done: 500, total: 1_000, atMs: 100 },
        { unitId: "archive", done: 1_000, total: 1_000, atMs: 100 },
      ]);
    }).pipe(Effect.scoped),
  );
});
