import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import type * as Scope from "effect/Scope";
import { expectTypeOf } from "vitest";

import { startDeviceAuthServer, type DeviceAuthServerError } from "./device-auth-server.js";

it.effect("restores seeded device state and clears prior requests between runs", () =>
  Effect.gen(function* () {
    const start = startDeviceAuthServer({ initialOutcome: "denied", additionalTokens: ["extra"] });
    expectTypeOf<Effect.Services<typeof start>>().toEqualTypeOf<Scope.Scope>();
    expectTypeOf<Effect.Error<typeof start>>().toEqualTypeOf<DeviceAuthServerError>();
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
