import { expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Semaphore from "effect/Semaphore";
import * as Tracer from "effect/Tracer";
import { withWorkspaceStateWrite } from "./shared.js";

it.effect.each(["released", "interrupted while waiting", "interrupted at admission"] as const)(
  "traces only queued document writes and releases permits when %s",
  (outcome) =>
    Effect.gen(function* () {
      const mutex = yield* Semaphore.make(1);
      const waiting = yield* Deferred.make<void>();
      let writes = 0;
      const write = withWorkspaceStateWrite(
        mutex,
        "settings",
      )(
        Effect.sync(() => {
          writes++;
        }),
      );
      yield* mutex.take(1);
      const waits: Array<Tracer.NativeSpan> = [];
      const writer = yield* Effect.withFiber((fiber) =>
        write.pipe(
          Effect.withTracer(
            Tracer.make({
              span(options) {
                const span = new Tracer.NativeSpan(options);
                if (span.name === "axm.wait.document-writer") {
                  waits.push(span);
                  Deferred.doneUnsafe(waiting, Effect.void);
                  const end = span.end.bind(span);
                  span.end = (time, exit) => {
                    end(time, exit);
                    if (outcome === "interrupted at admission") fiber.interruptUnsafe();
                  };
                }
                return span;
              },
            }),
          ),
        ),
      ).pipe(Effect.forkChild);
      yield* Deferred.await(waiting);
      expect(writes).toBe(0);
      if (outcome === "interrupted while waiting") yield* Fiber.interrupt(writer);
      yield* mutex.release(1);
      if (outcome === "released") yield* Fiber.join(writer);
      else {
        expect(Exit.hasInterrupts(yield* Fiber.await(writer))).toBe(true);
        expect(writes).toBe(0);
        yield* write;
      }
      yield* withWorkspaceStateWrite(
        mutex,
        "settings",
      )(Effect.void).pipe(
        Effect.withTracer(
          Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options);
              if (span.name === "axm.wait.document-writer") waits.push(span);
              return span;
            },
          }),
        ),
      );
      expect(waits).toHaveLength(1);
      expect(waits[0]?.status._tag).toBe("Ended");
      expect(waits[0]?.attributes.get("axm.wait.owner")).toBe("settings");
      expect(writes).toBe(1);
      expect(yield* mutex.takeIfAvailable(1)).toBe(true);
      yield* mutex.release(1);
    }),
);
