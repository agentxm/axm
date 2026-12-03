import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { MAX_RESOLUTION_RESPONSE_BYTES } from "@agentxm/registry-protocol/unstable/registry/resolution-metadata";
import { captureRegistryErrorResponseBodies } from "./response-body.js";

const url = "https://registry.example.test/v1/resolutions";

// 503 guards the error-body retention path, which must read only bounded bytes.
for (const status of [200, 503]) {
  it.effect(`cancels an oversized ${status} resolution body before retaining or decoding it`, () =>
    Effect.gen(function* () {
      let cancelled = false;
      const client = captureRegistryErrorResponseBodies(
        HttpClient.make((request) =>
          Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              new Response(
                new ReadableStream(
                  {
                    pull(controller) {
                      controller.enqueue(new Uint8Array(MAX_RESOLUTION_RESPONSE_BYTES / 2));
                    },
                    cancel() {
                      cancelled = true;
                    },
                  },
                  { highWaterMark: 0 },
                ),
                { status },
              ),
            ),
          ),
        ),
      );
      const result = yield* Effect.result(client.post(url));
      expect(Result.isFailure(result)).toBe(true);
      if (Result.isFailure(result))
        expect(result.failure.reason).toMatchObject({ _tag: "DecodeError" });
      expect(cancelled).toBe(true);
    }),
  );
}
