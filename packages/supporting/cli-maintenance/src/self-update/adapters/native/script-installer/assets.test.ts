import { expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as TestClock from "effect/testing/TestClock";

import { makeScriptReleaseAssets } from "./assets.js";

const url = "https://releases.example.test/axm";

it.effect("times out a stalled response after progress and releases its transport", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<AbortSignal>();
    const consumed = yield* Deferred.make<number>();
    const client = HttpClient.make((request, _url, signal) =>
      Effect.gen(function* () {
        yield* Deferred.succeed(started, signal);
        return HttpClientResponse.fromWeb(
          request,
          new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(new Uint8Array([1, 2, 3]));
              },
            }),
          ),
        );
      }),
    );
    const download = makeScriptReleaseAssets(client).binary(url, (bytes) =>
      Deferred.succeed(consumed, bytes).pipe(Effect.asVoid),
    );
    const fiber = yield* download.pipe(Stream.runDrain, Effect.flip, Effect.forkChild);
    const signal = yield* Deferred.await(started);
    expect(yield* Deferred.await(consumed)).toBe(3);
    expect(signal.aborted).toBe(false);
    yield* TestClock.adjust("60 seconds");
    expect((yield* Fiber.join(fiber)).category).toBe("timeout");
    expect(signal.aborted).toBe(true);
  }),
);

it.effect("closes an unread checksum response on status failure", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<AbortSignal>();
    const client = HttpClient.make((request, _url, signal) =>
      Deferred.succeed(started, signal).pipe(
        Effect.as(
          HttpClientResponse.fromWeb(request, new Response("unavailable", { status: 503 })),
        ),
      ),
    );
    const failure = yield* Effect.flip(makeScriptReleaseAssets(client).checksums(url));
    expect(failure.category).toBe("unavailable");
    expect((yield* Deferred.await(started)).aborted).toBe(true);
  }),
);
