import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Semaphore from "effect/Semaphore";
import * as Tracer from "effect/Tracer";
import { withWorkspaceStateWrite } from "./shared.js";

it.effect("releases the document permit when cancellation arrives at diagnostic admission", () =>
  Effect.gen(function* () {
    const mutex = yield* Semaphore.make(1);
    let writes = 0;
    const mutation = Effect.sync(() => {
      writes++;
    });
    const pending = yield* Effect.withFiber((fiber) =>
      withWorkspaceStateWrite(
        mutex,
        "settings",
      )(mutation).pipe(
        Effect.withTracer(
          Tracer.make({
            span(options) {
              const span = new Tracer.NativeSpan(options);
              const end = span.end.bind(span);
              span.end = (time, exit) => {
                end(time, exit);
                if (span.name === "axm.wait.document-writer") fiber.interruptUnsafe();
              };
              return span;
            },
          }),
        ),
      ),
    ).pipe(Effect.forkChild);
    expect(Exit.hasInterrupts(yield* Fiber.await(pending))).toBe(true);
    expect(writes).toBe(0);
    yield* withWorkspaceStateWrite(mutex, "settings")(mutation);
    expect(writes).toBe(1);
  }),
);

for (const outcome of ["released", "interrupted"] as const) {
  it.effect(`holds the mutation until admission and releases the permit when ${outcome}`, () =>
    Effect.gen(function* () {
      const mutex = yield* Semaphore.make(1);
      yield* mutex.take(1);
      let writes = 0;
      const mutation = Effect.sync(() => {
        writes++;
      });
      const writer = yield* withWorkspaceStateWrite(
        mutex,
        "settings",
      )(mutation).pipe(Effect.forkChild);
      yield* Effect.yieldNow;
      expect(writes).toBe(0);
      if (outcome === "released") {
        yield* mutex.release(1);
        yield* Fiber.join(writer);
      } else {
        yield* Fiber.interrupt(writer);
        expect(writes).toBe(0);
        yield* mutex.release(1);
        yield* withWorkspaceStateWrite(mutex, "settings")(mutation);
      }
      expect(writes).toBe(1);
      yield* mutex.take(1);
      yield* mutex.release(1);
    }),
  );
}
