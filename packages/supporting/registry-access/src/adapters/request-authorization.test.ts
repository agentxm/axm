/**
 * Unit tests for the Registry request authorization.
 *
 * Covers: authority-context generations as the presented credential changes,
 * and the single retry after a renewed session is rejected again.
 */

import { RegistryContextTest } from "@agentxm/registry-client/testing";
import { describe, it } from "@effect/vitest";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as ConfigProvider from "effect/ConfigProvider";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { expect } from "vitest";

import type { CredentialFile } from "../credentials/schema.js";
import { TokenExchangeLive } from "../authentication/auth-client.js";
import {
  CredentialStoreSessionLive,
  CredentialStoreTest,
} from "../credentials/credential-store.js";
import { SessionRefresherLive } from "../credentials/session-refresh.js";
import { AuthorizedTransportAt } from "./test-helpers.js";
import { RegistryHttpClient, RegistryRequestAuthorization } from "@agentxm/registry-client";
import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { RegistryRequestAuthorizationLive } from "./request-authorization.js";
import { WorkloadCredentialsTest } from "../credentials/workload-credentials.js";

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const REGISTRY_URL = "https://registry.agentxm.ai";

const makeMockHttpClient = (handler: (request: HttpClientRequest.HttpClientRequest) => Response) =>
  HttpClient.make((request) =>
    Effect.sync(() => HttpClientResponse.fromWeb(request, handler(request))),
  );

/** The mock answers the authorized transport and the plain Registry transport alike. */
const mockTransportLayer = (client: HttpClient.HttpClient) =>
  Layer.merge(
    Layer.succeed(HttpClient.HttpClient, client),
    Layer.succeed(RegistryHttpClient, client),
  );

/** Requests see no ambient token unless a test supplies one. */
const emptyEnvironment = ConfigProvider.fromEnv({ env: {} });

/** Run with the given process environment in place of the empty one. */
const withEnvironment =
  (environment: Record<string, string>) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.provideService(
      effect,
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({ env: environment, preserveEmptyStrings: true }),
    );

const makeTestLayers = (
  handler: (request: HttpClientRequest.HttpClientRequest) => Response,
  credentialData?: CredentialFile,
) => {
  const baseClientLayer = mockTransportLayer(makeMockHttpClient(handler));
  const credStoreLayer = Layer.provide(
    CredentialStoreSessionLive,
    CredentialStoreTest({ initialData: credentialData }),
  );
  const registryContextLayer = RegistryContextTest(REGISTRY_URL);
  const refresherLayer = Layer.provide(
    SessionRefresherLive,
    Layer.mergeAll(Layer.provide(TokenExchangeLive, baseClientLayer), credStoreLayer),
  );
  const dependencies = Layer.mergeAll(
    WorkloadCredentialsTest(),
    credStoreLayer,
    refresherLayer,
    registryContextLayer,
  );

  return Layer.mergeAll(
    Layer.provide(AuthorizedTransportAt(REGISTRY_URL), Layer.merge(dependencies, baseClientLayer)),
    Layer.provide(RegistryRequestAuthorizationLive, dependencies),
    ConfigProvider.layer(emptyEnvironment),
  );
};

const futureExpiry = () => DateTime.add(DateTime.nowUnsafe(), { hours: 1 });

const storedCredentials = () => ({
  version: 1 as const,
  registries: {
    [REGISTRY_URL]: {
      accounts: {
        "@alice": {
          access_token: "axm_ses_stored",
          refresh_token: "axm_ref_stored",
          expires_at: futureExpiry(),
          active: true,
        },
      },
    },
  },
});

// -----------------------------------------------------------------------------
// Tests
// -----------------------------------------------------------------------------

describe("RegistryRequestAuthorization", () => {
  it.effect(
    "keeps authority contexts opaque and changes generation with the presented credential",
    () =>
      Effect.gen(function* () {
        const authorization = yield* RegistryRequestAuthorization;
        const endpoint = decodeHttpRegistryEndpointSync(REGISTRY_URL);
        const anonymous = yield* authorization.currentContext(endpoint);
        const first = yield* authorization
          .currentContext(endpoint)
          .pipe(withEnvironment({ AXM_TOKEN: "first-secret" }));
        const same = yield* authorization
          .currentContext(endpoint)
          .pipe(withEnvironment({ AXM_TOKEN: "first-secret" }));
        const second = yield* authorization
          .currentContext(endpoint)
          .pipe(withEnvironment({ AXM_TOKEN: "second-secret" }));
        const other = yield* authorization.currentContext(
          decodeHttpRegistryEndpointSync("https://other.example.test"),
        );
        expect(first.id).toBe(anonymous.id);
        expect(first.generation).toBe(anonymous.generation + 1);
        expect(same).toEqual(first);
        expect(second.id).toBe(first.id);
        expect(second.generation).toBe(first.generation + 1);
        expect(other.id).not.toBe(first.id);
        expect(JSON.stringify([anonymous, first, same, second, other])).not.toContain("secret");
        expect(yield* authorization.currentContext(endpoint).pipe(Effect.flip)).toMatchObject({
          category: "auth",
        });
      }).pipe(
        Effect.provide(
          makeTestLayers(() => {
            throw new Error("Context lookup must not send HTTP");
          }),
        ),
      ),
  );

  it.effect("only retries once after refresh (single retry)", () => {
    let mainRequestCount = 0;

    const layers = makeTestLayers((req) => {
      if (req.url.includes("/v1/auth/token")) {
        return new Response(
          JSON.stringify({
            access_token: "axm_ses_refreshed",
            refresh_token: "axm_ref_refreshed",
            token_type: "Bearer",
            expires_in: 3600,
            expires_at: DateTime.formatIso(futureExpiry()),
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      mainRequestCount++;
      // Always return 401 — the middleware should still only retry once
      return new Response("unauthorized", { status: 401 });
    }, storedCredentials());

    return Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const request = HttpClientRequest.get(`${REGISTRY_URL}/v1/extensions`);
      const response = yield* client.execute(request);
      // Retry also returned 401 — middleware returns it
      expect(response.status).toBe(401);
      // Original request + 1 retry = 2
      expect(mainRequestCount).toBe(2);
    }).pipe(Effect.provide(layers));
  });
});
