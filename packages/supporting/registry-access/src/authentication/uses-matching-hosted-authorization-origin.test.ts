import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as HttpClient from "effect/http/HttpClient";
import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import { AuthClient } from "./auth-client.js";
import { authClientOver } from "./test-support/test-helpers.js";

/** Constructing an authorization URL is a pure derivation; no request is sent. */
const refusesHttp = HttpClient.make(() =>
  Effect.die("Authorization URL construction must not send HTTP requests"),
);

describe("Browser sign-in authorization origin", () => {
  for (const { registry, web } of [
    { registry: "https://registry.agentxm.ai", web: "https://agentxm.ai" },
    { registry: "https://registry-dev.agentxm.ai", web: "https://web-dev.agentxm.ai" },
    { registry: "http://localhost:4300", web: "http://localhost:4200" },
    { registry: "http://127.0.0.1:4320", web: "http://127.0.0.1:4220" },
  ]) {
    it.effect(`pairs ${registry} with ${web}`, () =>
      Effect.gen(function* () {
        const client = yield* AuthClient;
        const endpoint = decodeHttpRegistryEndpointSync(registry);
        const url = new URL(
          client.buildAuthorizeUrl(endpoint, {
            expiresAt: DateTime.makeUnsafe("2026-05-12T12:00:00.000Z"),
            challenge: "fixture-challenge",
            state: "fixture-state",
            redirectUri: "http://127.0.0.1:49152/callback",
          }),
        );
        expect(url.origin).toBe(web);
        expect(client.getAuthorizationIssuer(endpoint)).toBe(web);
      }).pipe(Effect.provide(authClientOver(refusesHttp))),
    );
  }
});
