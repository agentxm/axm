import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { RegistryHttpClient } from "@agentxm/registry-client";

import { TokenExchangeTest } from "../authentication/auth-client.js";
import {
  GitHubActionsIdentity,
  WorkloadCredentials,
  WorkloadCredentialsLive,
} from "./workload-credentials.js";

const registry = decodeHttpRegistryEndpointSync("https://registry.example.test");
const identity = new GitHubActionsIdentity({
  requestUrl: "https://actions.example.test/token?api-version=2.0",
  requestToken: "fixture-request-token",
});

const makeLayer = (expiresIn: (exchange: number) => { readonly seconds: number }) => {
  const counts = { idTokens: 0, exchanges: 0 };
  const transport = HttpClient.make((request) =>
    Effect.sync(() => {
      counts.idTokens += 1;
      return HttpClientResponse.fromWeb(
        request,
        new Response(JSON.stringify({ value: `fixture-id-token-${String(counts.idTokens)}` }), {
          headers: { "content-type": "application/json" },
        }),
      );
    }),
  );
  const exchange = TokenExchangeTest({
    exchangeWorkloadToken: (subjectToken) =>
      Effect.gen(function* () {
        counts.exchanges += 1;
        const now = yield* DateTime.now;
        return {
          access_token: `workload-for-${subjectToken}`,
          expires_at: DateTime.add(now, expiresIn(counts.exchanges)),
        };
      }),
  });
  return {
    counts,
    layer: Layer.provide(
      WorkloadCredentialsLive(Effect.succeed(decodeHandleSync("@example"))),
      Layer.merge(Layer.succeed(RegistryHttpClient, transport), exchange),
    ),
  };
};

describe("WorkloadCredentialsLive", () => {
  it.effect("exchanges a fresh identity token when the held workload token is lapsing", () => {
    // The first exchange answers with a token already inside the expiry skew.
    const { counts, layer } = makeLayer((exchange) => ({ seconds: exchange === 1 ? 30 : 900 }));
    return Effect.gen(function* () {
      const workload = yield* WorkloadCredentials;
      const token = yield* workload.tokenFor(identity, registry);
      expect(token.token).toBe("workload-for-fixture-id-token-2");
      expect(counts).toEqual({ idTokens: 2, exchanges: 2 });
      // The renewed token is kept.
      yield* workload.tokenFor(identity, registry);
      expect(counts).toEqual({ idTokens: 2, exchanges: 2 });
    }).pipe(Effect.provide(layer));
  });
});
