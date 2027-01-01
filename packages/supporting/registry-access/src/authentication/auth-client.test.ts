/**
 * Unit tests for AuthClient service.
 *
 * Covers: the authorization request, device token polling (RFC 8628 states),
 * token refresh, token revocation, identity queries, and token listing.
 *
 * Tests exercise the generated registry client integration by providing
 * mock HTTP responses that match the generated schema expectations.
 */

import { describe, it } from "@effect/vitest";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as TestClock from "effect/testing/TestClock";
import { expect } from "vitest";

import { AuthClient, TokenExchange, TokenExchangeLive } from "./auth-client.js";
import {
  isRegistryClientFailure,
  RegistryHttpClient,
  type RegistryClientFailure,
} from "@agentxm/registry-client";
import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { authClientOver } from "./test-support/test-helpers.js";
import { recordTrace } from "../test-support/test-helpers.js";
import { isRejectedCredential, RegistryAccessFailed, type AuthError } from "./errors.js";

const asRegistryFailure = (error: AuthError): RegistryClientFailure => {
  if (isRegistryClientFailure(error)) return error;
  throw new Error(`Expected a registry client failure, got ${error._tag}`);
};

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const REGISTRY_URL = "https://registry.agentxm.ai";
const ENDPOINT = decodeHttpRegistryEndpointSync(REGISTRY_URL);

const makeMockHttpClient = (handler: (request: HttpClientRequest.HttpClientRequest) => Response) =>
  HttpClient.make((request) =>
    Effect.sync(() => HttpClientResponse.fromWeb(request, handler(request))),
  );

const makeNetworkErrorHttpClient = () =>
  HttpClient.make((request) =>
    Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request,
          cause: new Error("ECONNREFUSED"),
          description: "Connection refused",
        }),
      }),
    ),
  );

const makeTestLayer = (handler: (request: HttpClientRequest.HttpClientRequest) => Response) =>
  authClientOver(makeMockHttpClient(handler));

/** Build a valid token endpoint JSON response body. */
const makeTokenResponse = (overrides?: {
  readonly access_token?: string;
  readonly refresh_token?: string;
  readonly expires_at?: string;
  readonly expires_in?: number;
}) => ({
  access_token: overrides?.access_token ?? "axm_ses_new",
  refresh_token: overrides?.refresh_token ?? "axm_ref_new",
  token_type: "Bearer",
  expires_in: overrides?.expires_in ?? 3600,
  expires_at: overrides?.expires_at ?? "2030-01-01T01:00:00.000Z",
});

/** Build a valid DeviceTokenOAuthError-compatible JSON error body. */
type OAuthDeviceError = "authorization_pending" | "slow_down" | "expired_token" | "access_denied";

const makeOAuthError = (error: OAuthDeviceError) => ({
  kind: "TokenOAuthError",
  error,
  error_description: `OAuth error: ${error}`,
});

/** Build a valid AuthGetMe200-compatible JSON response body. */
const makeMeResponse = () => ({
  principal: { kind: "user" },
  user: {
    id: "user_01h455vb4pexka56gq5w2r7cpc",
    handle: "@alice",
    email: "alice@example.com",
  },
  token: {
    id: "tok_01h455vb4pexka56gq5w2r7cpc",
    type: "session",
    name: null,
    prefix: null,
    permissions: null,
    authority: "account",
    expiresAt: "2030-01-01T01:00:00.000Z",
    approvedAt: "2029-12-31T23:59:00.000Z",
    trustedPublisher: null,
  },
});

// Build an UnauthorizedError-compatible JSON error body.
const makeUnauthorizedError = () => ({
  type: "https://registry.agentxm.ai/v1/problems/unauthorized",
  title: "Unauthorized",
  status: 401,
  detail: "Invalid or expired token",
  code: "unauthorized",
});

// -----------------------------------------------------------------------------
// buildAuthorizeUrl
// -----------------------------------------------------------------------------

describe("AuthClient.buildAuthorizeUrl", () => {
  // Wire shape for the authorization request, demoted here from
  // cli/login/uses-matching-hosted-authorization-origin, which states only the
  // origin and issuer rule.
  it.effect("binds the request with PKCE S256, the state, and the loopback redirect", () => {
    const layer = makeTestLayer(() => new Response(null, { status: 204 }));

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const url = new URL(
        client.buildAuthorizeUrl(ENDPOINT, {
          expiresAt: DateTime.makeUnsafe("2026-05-12T12:00:00.000Z"),
          challenge: "fixture-challenge",
          state: "fixture-state",
          redirectUri: "http://127.0.0.1:49152/callback",
        }),
      );

      expect(url.pathname).toBe("/oauth/authorize");
      expect(url.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:49152/callback");
      expect(url.searchParams.get("code_challenge_method")).toBe("S256");
      expect(url.searchParams.get("code_challenge")).toBe("fixture-challenge");
      expect(url.searchParams.get("state")).toBe("fixture-state");
    }).pipe(Effect.provide(layer));
  });
});

// -----------------------------------------------------------------------------
// exchangePkceCode
// -----------------------------------------------------------------------------

describe("AuthClient.exchangePkceCode", () => {
  it.effect("keeps the code, verifier and issued tokens out of span attributes", () => {
    const trace = recordTrace();
    const layer = makeTestLayer(() =>
      Response.json(
        makeTokenResponse({ access_token: "PRIVATE_ACCESS", refresh_token: "PRIVATE_REFRESH" }),
      ),
    );

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      yield* client.exchangePkceCode(ENDPOINT, {
        code: "PRIVATE_CODE",
        verifier: "PRIVATE_VERIFIER",
        redirectUri: "http://127.0.0.1/callback",
      });
      expect(trace.spans.some((span) => span.name === "axm.auth.request")).toBe(true);
      expect(
        JSON.stringify(trace.spans.map((span) => Object.fromEntries(span.attributes))),
      ).not.toContain("PRIVATE");
    }).pipe(Effect.provide(layer), Effect.withTracer(trace.tracer), Effect.withTracerEnabled(true));
  });
});

// -----------------------------------------------------------------------------
// pollDeviceToken
// -----------------------------------------------------------------------------

describe("AuthClient.pollDeviceToken", () => {
  it.effect("continues polling on authorization_pending then succeeds", () => {
    let callCount = 0;
    const expiresAt = "2030-01-01T01:00:00.000Z";

    const layer = makeTestLayer(() => {
      callCount++;
      if (callCount < 3) {
        return new Response(JSON.stringify(makeOAuthError("authorization_pending")), {
          status: 400,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify(
          makeTokenResponse({ access_token: "axm_ses_after_pending", expires_at: expiresAt }),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const result = yield* client.pollDeviceToken(ENDPOINT, "dev_123", 0);
      expect(result.access_token).toBe("axm_ses_after_pending");
      expect(callCount).toBe(3);
    }).pipe(Effect.provide(layer));
  });

  it.effect("fails with AUTH_LOGIN_CANCELLED on access_denied", () => {
    const layer = makeTestLayer(
      () =>
        new Response(JSON.stringify(makeOAuthError("access_denied")), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
    );

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const error = yield* client.pollDeviceToken(ENDPOINT, "dev_123", 0).pipe(Effect.flip);
      expect(error._tag).toBe("DeviceLoginDenied");
    }).pipe(Effect.provide(layer));
  });

  it.effect("fails with AUTH_LOGIN_FAILED on expired_token", () => {
    const layer = makeTestLayer(
      () =>
        new Response(JSON.stringify(makeOAuthError("expired_token")), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
    );

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const error = yield* client.pollDeviceToken(ENDPOINT, "dev_123", 0).pipe(Effect.flip);
      expect(error._tag).toBe("DeviceLoginCodeExpired");
    }).pipe(Effect.provide(layer));
  });

  it.effect("increases interval on slow_down then succeeds", () => {
    let callCount = 0;
    const expiresAt = "2030-01-01T01:00:00.000Z";

    const layer = makeTestLayer(() => {
      callCount++;
      if (callCount === 1) {
        return new Response(JSON.stringify(makeOAuthError("slow_down")), {
          status: 400,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify(
          makeTokenResponse({ access_token: "axm_ses_after_slowdown", expires_at: expiresAt }),
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      // Fork the polling effect so we can advance the TestClock past the
      // slow_down back-off interval (5 000 ms) without waiting real time.
      const fiber = yield* Effect.forkChild(client.pollDeviceToken(ENDPOINT, "dev_123", 0));
      yield* Effect.yieldNow;
      // Advance past the 5 s slow-down increment so the second poll fires.
      yield* TestClock.adjust("6 seconds");
      const result = yield* Fiber.join(fiber);
      expect(result.access_token).toBe("axm_ses_after_slowdown");
      expect(callCount).toBe(2);
    }).pipe(Effect.provide(layer));
  });
});

// -----------------------------------------------------------------------------
// TokenExchange.refreshToken
// -----------------------------------------------------------------------------

describe("TokenExchange.refreshToken", () => {
  const exchangeLayer = (handler: (request: HttpClientRequest.HttpClientRequest) => Response) =>
    Layer.provide(
      TokenExchangeLive,
      Layer.succeed(RegistryHttpClient, makeMockHttpClient(handler)),
    );

  it.effect("returns new tokens on success", () => {
    const expiresAt = "2026-03-10T12:30:00.000Z";

    const layer = exchangeLayer(
      () =>
        new Response(
          JSON.stringify(
            makeTokenResponse({
              access_token: "axm_ses_refreshed",
              refresh_token: "axm_ref_refreshed",
              expires_at: expiresAt,
              expires_in: 1800,
            }),
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const result = yield* exchange.refreshToken("axm_ref_old", ENDPOINT);
      expect(result.access_token).toBe("axm_ses_refreshed");
      expect(result.refresh_token).toBe("axm_ref_refreshed");
      expect(DateTime.formatIso(result.expires_at)).toBe(expiresAt);
    }).pipe(Effect.provide(layer));
  });

  it.effect("reports a refused refresh token as the session having ended", () => {
    const layer = exchangeLayer(
      () =>
        new Response(
          JSON.stringify({
            kind: "TokenOAuthError",
            error: "invalid_grant",
            error_description: "Refresh token expired or revoked",
          }),
          {
            status: 400,
            headers: { "content-type": "application/json" },
          },
        ),
    );

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const error = yield* exchange.refreshToken("axm_ref_expired", ENDPOINT).pipe(Effect.flip);
      expect(error._tag).toBe("SessionEnded");
    }).pipe(Effect.provide(layer));
  });

  it.effect("reports the Registry's own authentication refusal as the session having ended", () => {
    const layer = exchangeLayer(
      () =>
        new Response(JSON.stringify(makeUnauthorizedError()), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
    );

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const error = yield* exchange.refreshToken("axm_ref_expired", ENDPOINT).pipe(Effect.flip);
      expect(error._tag).toBe("SessionEnded");
    }).pipe(Effect.provide(layer));
  });

  it.effect("keeps the session when the Registry fails while renewing it", () => {
    const layer = exchangeLayer(() => new Response("unavailable", { status: 503 }));

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const error = yield* exchange.refreshToken("axm_ref_old", ENDPOINT).pipe(Effect.flip);
      expect(error._tag).toBe("RefreshUnavailable");
    }).pipe(Effect.provide(layer));
  });

  it.effect("keeps the session when the Registry cannot be reached", () => {
    const layer = Layer.provide(
      TokenExchangeLive,
      Layer.succeed(RegistryHttpClient, makeNetworkErrorHttpClient()),
    );

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const error = yield* exchange.refreshToken("axm_ref_old", ENDPOINT).pipe(Effect.flip);
      expect(error._tag).toBe("RefreshUnavailable");
    }).pipe(Effect.provide(layer));
  });

  // A refusal without the Registry's error document came from something in
  // front of the Registry, so it does not speak for the grant.
  for (const [name, response] of [
    [
      "an intermediary's refusal",
      () =>
        new Response("<html>Forbidden</html>", {
          status: 403,
          headers: { "content-type": "text/html" },
        }),
    ],
  ] as const) {
    it.effect(`keeps the session on ${name}`, () =>
      Effect.gen(function* () {
        const exchange = yield* TokenExchange;
        const error = yield* exchange.refreshToken("axm_ref_old", ENDPOINT).pipe(Effect.flip);
        expect(error._tag).toBe("RefreshUnavailable");
      }).pipe(Effect.provide(exchangeLayer(response))),
    );
  }

  it.effect("does not blame the network for an accepted grant it cannot read", () => {
    const layer = exchangeLayer(
      () =>
        new Response(JSON.stringify({ access_token: "axm_ses_refreshed" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const error = yield* exchange.refreshToken("axm_ref_old", ENDPOINT).pipe(Effect.flip);
      expect(error._tag).toBe("RegistryAccessFailed");
      expect(error instanceof RegistryAccessFailed ? error.category : null).toBe("internal");
    }).pipe(Effect.provide(layer));
  });
});

describe("TokenExchange.revokeToken", () => {
  const exchangeLayer = (handler: (request: HttpClientRequest.HttpClientRequest) => Response) =>
    Layer.provide(
      TokenExchangeLive,
      Layer.succeed(RegistryHttpClient, makeMockHttpClient(handler)),
    );

  it.effect("succeeds on 200", () => {
    const layer = exchangeLayer((req) => {
      expect(req.body._tag).toBe("Uint8Array");
      if (req.body._tag === "Uint8Array") {
        const payload = new URLSearchParams(new TextDecoder().decode(req.body.body));
        expect(payload.get("token_type_hint")).toBe("refresh_token");
      }
      return new Response("", { status: 200 });
    });

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      yield* exchange.revokeToken("axm_ref_revoke", ENDPOINT);
    }).pipe(Effect.provide(layer));
  });

  // The caller decides that sign-out continues without a confirmed revoke, so
  // it has to be told when there was none.
  it.effect("reports a server error", () => {
    const layer = exchangeLayer(() => new Response("internal error", { status: 500 }));

    return Effect.gen(function* () {
      const exchange = yield* TokenExchange;
      const error = yield* exchange.revokeToken("axm_ref_revoke", ENDPOINT).pipe(Effect.flip);
      expect(error.category).toBe("internal");
    }).pipe(Effect.provide(layer));
  });
});

// -----------------------------------------------------------------------------
// getMe
// -----------------------------------------------------------------------------

describe("AuthClient.getMe", () => {
  it.effect("presents a just-issued token it is named", () => {
    let capturedAuth: string | null = null;

    const layer = makeTestLayer((req) => {
      const authorization = req.headers["authorization"];
      capturedAuth = typeof authorization === "string" ? authorization : null;
      return new Response(JSON.stringify(makeMeResponse()), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const result = yield* client.getMe(ENDPOINT, "axm_ses_test");
      expect(capturedAuth).toBe("Bearer axm_ses_test");
      expect(result.userHandle).toBe("@alice");
    }).pipe(Effect.provide(layer));
  });

  it.effect("reports the publishing organization without inventing a user", () => {
    const body = {
      principal: { kind: "trusted_publisher", owner: { kind: "organization", handle: "@acme" } },
      token: {
        ...makeMeResponse().token,
        type: "oidc",
        authority: "limited",
        approvedAt: null,
        trustedPublisher: { id: "tpub_01h455vb4pexka56gq5w2r7cpc", name: "release" },
      },
    };
    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const result = yield* client.getMe(ENDPOINT);
      expect(result.userHandle).toBe("@acme");
      expect(result.email).toBeNull();
      expect(result.trustedPublisher).toEqual({ name: "release" });
    }).pipe(Effect.provide(makeTestLayer(() => Response.json(body))));
  });

  it.effect("decodes an ended token as a credential rejection", () => {
    const body = {
      type: "https://registry.agentxm.ai/v1/problems/token_ended",
      status: 401,
      detail: "The presented token has ended.",
      code: "token_expired",
      tokenId: "fixture-token",
      tokenPrefix: "axmt_fixture",
      endedAt: "2026-10-15T00:00:00.000Z",
    };
    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const error = asRegistryFailure(yield* client.getMe(ENDPOINT).pipe(Effect.flip));
      expect(isRejectedCredential(error)).toBe(true);
    }).pipe(Effect.provide(makeTestLayer(() => Response.json(body, { status: 401 }))));
  });
});

describe("AuthClient tokens on the wire", () => {
  const permissions = { permission: "publish", owners: ["@alice"], extensions: [] } as const;

  it.effect("lists tokens by cursor and reads the camelCase page", () => {
    const queries: Array<Record<string, string>> = [];
    const layer = makeTestLayer((request) => {
      const url = Option.getOrThrow(HttpClientRequest.toUrl(request));
      queries.push(Object.fromEntries(url.searchParams));
      return Response.json({
        tokens: [
          {
            id: "tok_01h455vb4pexka56gq5w2r7cpc",
            name: "ci",
            type: "pat",
            permissions,
            createdAt: "2026-01-01T00:00:00.000Z",
            expiresAt: "2026-02-01T00:00:00.000Z",
            lastUsedAt: null,
          },
        ],
        cursor: "eyJ2IjoxLCJpZCI6Im5leHQifQ._-signature",
        hasMore: true,
      });
    });

    return Effect.gen(function* () {
      const client = yield* AuthClient;
      const page = yield* client.listTokens(ENDPOINT, {
        limit: 10,
        cursor: "eyJ2IjoxLCJpZCI6ImZpcnN0In0._-signature",
      });

      expect(queries).toEqual([{ limit: "10", cursor: "eyJ2IjoxLCJpZCI6ImZpcnN0In0._-signature" }]);
      expect(page.hasMore).toBe(true);
      expect(page.cursor).toBe("eyJ2IjoxLCJpZCI6Im5leHQifQ._-signature");
      expect(page.tokens.map((token) => token.name)).toEqual(["ci"]);
      expect(page.tokens[0]?.lastUsedAt).toBeNull();
    }).pipe(Effect.provide(layer));
  });
});
