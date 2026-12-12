import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as TestClock from "effect/testing/TestClock";
import { makeLocalTraceReceiptWriter } from "./index.js";

it.effect("persists completion after a slow identity write outlasts its waiter", () =>
  Effect.gen(function* () {
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const calls: string[] = [];
    const writer = makeLocalTraceReceiptWriter({
      async write(bytes, offset, length) {
        const data = new TextDecoder().decode(bytes.subarray(offset, offset + length));
        if (data === "identity") {
          entered.resolve();
          await release.promise;
        }
        calls.push(data);
        return { bytesWritten: length };
      },
      async truncate(length) {
        calls.push("truncate " + length);
      },
      async close() {
        calls.push("close");
      },
    });
    const identity = yield* writer.write("identity").pipe(Effect.forkChild);
    yield* Effect.promise(() => entered.promise);
    yield* TestClock.adjust("101 millis");
    yield* Fiber.join(identity);
    const completion = yield* writer.write("final").pipe(Effect.forkChild);
    yield* Effect.yieldNow;
    expect(calls).toEqual([]);
    release.resolve();
    yield* Fiber.join(completion);
    yield* writer.close;
    expect(calls).toEqual(["identity", "final", "truncate 5", "close"]);
  }),
);
