import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import { Readable } from "node:stream";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import { makeReleaseStorage } from "./release-distribution-s3.js";

const provider = ConfigProvider.fromEnvRecord({
  RELEASE_R2_ACCOUNT_ID: "a".repeat(32),
  RELEASE_R2_BUCKET: "release-fixture",
  RELEASE_R2_ACCESS_KEY_ID: "fixture-access",
  RELEASE_R2_SECRET_ACCESS_KEY: "fixture-secret",
});

// Exercise the installed S3 SDK's serialization/signing and response decoding
// through its supported HTTP transport seam; no provider credentials or network.
describe("R2 release transport", () => {
  it.effect("sends conditional writes, preserves opaque ETags, and reads object bytes", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const requests: { headers: Record<string, string> }[] = [];
        const store = yield* makeReleaseStorage(provider, {
          handle: async (request: { readonly headers: Record<string, string> }) => {
            requests.push({ headers: request.headers });
            return {
              response: {
                statusCode: 200,
                headers: { etag: '"opaque-etag"' },
                body: Readable.from([Buffer.from("1.2.3\n")]),
              },
            };
          },
        });
        const object = yield* store.read("latest.txt");
        expect(object?.etag).toBe('"opaque-etag"');
        expect(new TextDecoder().decode(object?.bytes)).toBe("1.2.3\n");
        const metadata = { contentType: "text/plain", cacheControl: "no-store" };
        yield* store.put("latest.txt", new TextEncoder().encode("1.2.4\n"), {
          ...metadata,
          condition: { etag: '"opaque-etag"' },
        });
        yield* store.put("cli-v1.2.4/install.sh", new TextEncoder().encode("script"), {
          ...metadata,
          condition: { absent: true },
        });
        expect(requests[1]?.headers["if-match"]).toBe('"opaque-etag"');
        expect(requests[2]?.headers["if-none-match"]).toBe("*");
        expect(requests[1]?.headers["cache-control"]).toBe("no-store");
      }),
    ),
  );

  it.effect("closes an unread body when the object lacks an ETag", () =>
    Effect.gen(function* () {
      const body = new Readable({ read: () => undefined });
      const store = yield* makeReleaseStorage(provider, {
        handle: async () => ({ response: { statusCode: 200, headers: {}, body } }),
      });
      expect((yield* Effect.flip(store.read("latest.txt"))).detail).toBe(
        "S3 transport or response failure",
      );
      expect(body.destroyed).toBe(true);
    }).pipe(Effect.scoped),
  );

  it.effect("aborts the response stream if a read is interrupted after headers", () =>
    Effect.gen(function* () {
      const reading = yield* Deferred.make<void>();
      const body = new Readable({
        read() {
          Deferred.doneUnsafe(reading, Effect.void);
        },
      });
      const store = yield* makeReleaseStorage(provider, {
        handle: async () => ({ response: { statusCode: 200, headers: { etag: '"v1"' }, body } }),
      });
      const fiber = yield* Effect.forkChild(store.read("latest.txt"));
      yield* Deferred.await(reading);
      yield* Fiber.interrupt(fiber);
      expect(body.destroyed).toBe(true);
    }).pipe(Effect.scoped),
  );

  it.effect(
    "distinguishes missing keys from denied reads and does not retry conditional failures",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const replies = [
            { status: 404, code: "NoSuchKey" },
            { status: 403, code: "AccessDenied" },
            { status: 412, code: "PreconditionFailed" },
          ];
          let calls = 0;
          const store = yield* makeReleaseStorage(provider, {
            handle: async () => {
              const reply = replies[calls++];
              if (reply === undefined) throw new Error("Unexpected retry");
              return {
                response: {
                  statusCode: reply.status,
                  headers: { "content-type": "application/xml" },
                  body: Readable.from([
                    Buffer.from(
                      `<Error><Code>${reply.code}</Code><Message>fixture-secret</Message></Error>`,
                    ),
                  ]),
                },
              };
            },
          });
          expect(yield* store.read("missing")).toBeNull();
          const denied = yield* Effect.flip(store.read("denied"));
          expect(denied.detail).toContain("AccessDenied");
          expect(denied.detail).not.toContain("fixture-secret");
          const conflict = yield* Effect.flip(
            store.put("latest.txt", new Uint8Array([1]), {
              contentType: "text/plain",
              cacheControl: "no-store",
              condition: { absent: true },
            }),
          );
          expect(conflict.detail).toContain("PreconditionFailed");
          expect(calls).toBe(3);
        }),
      ),
  );
});
