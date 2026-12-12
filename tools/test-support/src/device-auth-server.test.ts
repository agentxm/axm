import * as http from "node:http";
import * as Deferred from "effect/Deferred";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as Scope from "effect/Scope";
import { expectTypeOf } from "vitest";

import { startDeviceAuthServer } from "./device-auth-server.js";
import type { HttpFixtureError } from "./http-fixture.js";

it.effect("restores seeded device state and clears prior requests between runs", () =>
  Effect.gen(function* () {
    const start = startDeviceAuthServer({ initialOutcome: "denied", additionalTokens: ["extra"] });
    expectTypeOf<Effect.Services<typeof start>>().toEqualTypeOf<Scope.Scope>();
    expectTypeOf<Effect.Error<typeof start>>().toEqualTypeOf<HttpFixtureError>();
    const server = yield* start;
    const before = server.snapshot();
    expect(before.tokens.map(({ id }) => id)).toEqual([server.seededTokenId, "extra"]);
    server.setOutcome("approved");
    const response = yield* HttpClient.post(server.url + "/v1/auth/device/code");
    expect(response.status).toBe(200);
    yield* response.text;
    expect(server.snapshot().outcome).toBe("approved");
    expect(server.requests()).toMatchObject([{ method: "POST", pathname: "/v1/auth/device/code" }]);

    yield* server.reset;
    expect(server.requests()).toEqual([]);
    expect(server.snapshot()).toEqual(before);
  }).pipe(Effect.provide(FetchHttpClient.layer)),
);

it.live("shutdown closes a connection still waiting for the rest of a request", () =>
  Effect.gen(function* () {
    const closed = yield* Deferred.make<void>();
    yield* Effect.scopedWith((scope) =>
      Effect.gen(function* () {
        const server = yield* startDeviceAuthServer().pipe(Scope.provide(scope));
        // The client outlives the server. A 100 response proves the server has
        // accepted the request before we close its scope mid-body.
        const client = yield* Effect.acquireRelease(
          Effect.sync(() =>
            http.request(server.url + "/v1/auth/device/code", {
              method: "POST",
              headers: { Expect: "100-continue", "Content-Length": "2" },
            }),
          ),
          (client) => Effect.sync(() => client.destroy()),
        );
        client.once("close", () => Deferred.doneUnsafe(closed, Effect.void));
        yield* Effect.callback<void, Error>((resume) => {
          client.once("error", (error) => resume(Effect.fail(error)));
          client.once("continue", () => resume(Effect.void));
          client.write("x");
        });
      }),
    );
    yield* Deferred.await(closed).pipe(Effect.timeout("1 second"));
  }),
);
