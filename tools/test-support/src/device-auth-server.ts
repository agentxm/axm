/** A standalone loopback protocol fixture for process tests and development benchmarks. */
import * as http from "node:http";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export type DeviceOutcome = "approved" | "denied" | "expired" | "pending";

export class DeviceAuthServerError extends Data.TaggedError("DeviceAuthServerError")<{
  readonly operation: "listen" | "close";
  readonly cause: unknown;
}> {}

export interface DeviceAuthRequest {
  readonly method: string;
  readonly pathname: string;
  readonly query: Readonly<Record<string, string>>;
  readonly status: number;
  readonly requestBytes: number;
  readonly responseBytes: number;
}

const createdAt = "2026-01-01T00:00:00.000Z";
const expiresAt = "2099-01-01T00:00:00.000Z";
const sessionToken = "axm_ses_e2e";
const seededTokenId = "tok_01h455vb4pexka56gq5w2r7cpc";
// This deliberately bounded protocol fixture stays independent of production
// decoders. Registry-access tests exercise those decoders against its real HTTP.
const permission = Schema.Literals(["read", "publish", "admin"]);
const FixtureToken = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  type: Schema.String,
  permissions: Schema.Struct({
    permission,
    owners: Schema.Array(Schema.String),
    extensions: Schema.Array(Schema.String),
  }),
  createdAt: Schema.String,
  expiresAt: Schema.String,
  lastUsedAt: Schema.Null,
});
const seededToken = Schema.decodeUnknownSync(FixtureToken)({
  id: seededTokenId,
  name: "fixture-seeded-token",
  type: "pat",
  permissions: { permission: "read", owners: ["@alice"], extensions: [] },
  createdAt,
  expiresAt,
  lastUsedAt: null,
});

/**
 * Start a loopback device authorization fixture in the current scope. Listening failures
 * yield DeviceAuthServerError. The scope closes the server automatically and treats close
 * failures as defects.
 *
 * @example
 * ```ts
 * import * as Effect from "effect/Effect";
 * import { startDeviceAuthServer } from "@agentxm/test-support/auth-server";
 * Effect.scoped(Effect.gen(function* () {
 *   const server = yield* startDeviceAuthServer({ initialOutcome: "pending" });
 *   server.setOutcome("approved");
 *   const state = server.snapshot();
 *   yield* server.reset;
 *   return state;
 * }));
 * ```
 */
export const startDeviceAuthServer = ({
  initialOutcome = "pending",
  additionalTokens = [],
}: {
  readonly initialOutcome?: DeviceOutcome | undefined;
  /** Extra token IDs present at startup and after each reset. */
  readonly additionalTokens?: ReadonlyArray<string> | undefined;
} = {}) =>
  Effect.gen(function* () {
    let outcome = initialOutcome;
    const initialTokens = [seededToken, ...additionalTokens.map((id) => ({ ...seededToken, id }))];
    let tokens: Array<typeof FixtureToken.Type> = [...initialTokens];
    const requests: DeviceAuthRequest[] = [];
    const server = http.createServer((request, response) => {
      // The fixture owns unfinished requests through shutdown. Count wire bytes
      // directly without retaining a body or converting malformed UTF-8.
      request.on("error", () => response.destroy());
      const url = URL.parse(request.url ?? "/", "http://localhost");
      if (url === null) {
        response.writeHead(400).end();
        return;
      }
      const { pathname } = url;
      let requestBytes = 0;
      request.on("data", (chunk: Buffer) => {
        requestBytes += chunk.byteLength;
      });
      request.on("end", () => {
        const sendJson = (status: number, value?: unknown) => {
          const encoded = value === undefined ? "" : JSON.stringify(value);
          requests.push({
            method: request.method ?? "GET",
            pathname,
            query: Object.fromEntries(url.searchParams),
            status,
            requestBytes,
            responseBytes: Buffer.byteLength(encoded),
          });
          response.writeHead(status, { "content-type": "application/json" });
          response.end(encoded);
        };
        if (requestBytes > 64 * 1024) {
          sendJson(413, { error: "fixture_body_limit" });
          return;
        }
        if (request.method === "POST" && pathname === "/v1/auth/device/code") {
          const address = server.address();
          if (address === null || typeof address === "string") {
            sendJson(500, { error: "server_address_unavailable" });
            return;
          }
          const verificationUri = `http://127.0.0.1:${address.port}/device`;
          sendJson(200, {
            device_code: "device-secret",
            user_code: "ABCD-1234",
            verification_uri: verificationUri,
            verification_uri_complete: `${verificationUri}?user_code=ABCD-1234`,
            interval: 1,
            expires_in: 900,
          });
          return;
        }
        if (request.method === "POST" && pathname === "/v1/auth/token") {
          if (outcome === "approved") {
            sendJson(200, {
              access_token: sessionToken,
              refresh_token: "axm_ref_e2e",
              token_type: "Bearer",
              expires_in: 3600,
              expires_at: expiresAt,
            });
          } else {
            const error =
              outcome === "denied"
                ? "access_denied"
                : outcome === "expired"
                  ? "expired_token"
                  : "authorization_pending";
            sendJson(400, { kind: "TokenOAuthError", error, error_description: error });
          }
          return;
        }
        if (request.method === "POST" && pathname === "/v1/auth/revoke") {
          sendJson(200, {});
          return;
        }
        if (request.headers.authorization !== `Bearer ${sessionToken}`) {
          sendJson(401, {
            type: "https://registry.agentxm.ai/v1/problems/unauthorized",
            code: "unauthorized",
            status: 401,
            title: "Unauthorized",
          });
          return;
        }
        if (request.method === "GET" && pathname === "/v1/auth/me") {
          sendJson(200, {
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
              expiresAt,
              approvedAt: createdAt,
              trustedPublisher: null,
            },
          });
          return;
        }
        if (request.method === "GET" && pathname === "/v1/tokens") {
          const cursor = url.searchParams.get("cursor");
          const offset = cursor === null ? 0 : tokens.findIndex((token) => token.id === cursor) + 1;
          const limit = Number(url.searchParams.get("limit") ?? 50);
          if (
            (cursor !== null && offset === 0) ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
          ) {
            sendJson(400, { error: "invalid_page" });
            return;
          }
          const page = tokens.slice(offset, offset + limit);
          const hasMore = offset + page.length < tokens.length;
          sendJson(200, { tokens: page, cursor: hasMore ? page.at(-1)?.id : null, hasMore });
          return;
        }
        if (request.method === "DELETE" && pathname.startsWith("/v1/tokens/")) {
          const id = pathname.slice("/v1/tokens/".length);
          tokens = tokens.filter((token) => token.id !== id);
          sendJson(204);
          return;
        }
        sendJson(404, { error: "not_found" });
      });
    });
    yield* Effect.acquireRelease(
      Effect.callback<void, DeviceAuthServerError>((resume) => {
        const onError = (cause: Error) =>
          resume(Effect.fail(new DeviceAuthServerError({ operation: "listen", cause })));
        server.once("error", onError);
        server.listen(0, "127.0.0.1", () => {
          server.off("error", onError);
          resume(Effect.void);
        });
      }),
      // Only this finalizer can close the listener. A missing listener here
      // violates ownership of the successfully acquired server.
      () =>
        Effect.callback<void>((resume) => {
          server.close((cause) =>
            resume(
              cause
                ? Effect.die(new DeviceAuthServerError({ operation: "close", cause }))
                : Effect.void,
            ),
          );
          // Stop accepting first, then release active incomplete bodies too.
          server.closeAllConnections();
        }),
    );
    const address = server.address();
    if (address === null || typeof address === "string")
      return yield* new DeviceAuthServerError({
        operation: "listen",
        cause: "Expected TCP address",
      });
    return {
      url: `http://127.0.0.1:${address.port}`,
      seededTokenId,
      /** Change how subsequent polls resolve. */
      setOutcome: (next: DeviceOutcome) => {
        outcome = next;
      },
      /** Requests handled since startup or reset, in order. */
      requests: (): ReadonlyArray<DeviceAuthRequest> => requests.map((request) => ({ ...request })),
      /** Read the current poll outcome and token set. */
      snapshot: () => ({ outcome, tokens: tokens.map((token) => ({ ...token })) }),
      /** Restore seeded state and clear the request log between runs. */
      reset: Effect.sync(() => {
        outcome = initialOutcome;
        tokens = [...initialTokens];
        requests.length = 0;
      }),
    };
  });
