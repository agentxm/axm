/**
 * Authorization Code + PKCE login over a loopback redirect.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { createHash, randomBytes } from "node:crypto";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { HttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { credentialKey } from "../credentials/credential-key.js";

import { AuthClient } from "../authentication/auth-client.js";
import {
  CredentialStore,
  makePersistedCredentialsUnsupportedError,
} from "../credentials/credential-store.js";
import { DeviceLoginInteraction } from "../authentication/device-login.js";
import {
  loginCommand,
  makeLoginResult,
  type LoginIdentity,
} from "../authentication/login-output.js";
import { AuthLoginPresenter } from "../authentication/login-presenter.js";
import { RegistryAccessFailed } from "../authentication/errors.js";
import { LoopbackCallbackRejected, startLoopbackServer } from "./loopback-server.js";
import type { NormalizedTokenResponse } from "../authentication/oauth-contract.js";

const UNKNOWN_HANDLE = normalizeHandle("@unknown");
// Human approval window for the browser/login round trip. The issued
// authorization code remains shorter-lived on the registry side.
export const LOOPBACK_TIMEOUT_MINUTES = 15;
const LOOPBACK_TIMEOUT = Duration.minutes(LOOPBACK_TIMEOUT_MINUTES);

const makePkceVerifier = (): string => randomBytes(64).toString("base64url");

const makePkceChallenge = (verifier: string): string =>
  createHash("sha256").update(verifier).digest("base64url");

const makeOAuthState = (): string => randomBytes(32).toString("base64url");

const persistLoginCredentials = (endpoint: HttpRegistryEndpoint, token: NormalizedTokenResponse) =>
  Effect.gen(function* () {
    const authClient = yield* AuthClient;
    const credStore = yield* CredentialStore;

    const meResult = yield* authClient
      .getMe(endpoint, token.access_token)
      .pipe(Effect.retry({ times: 1 }), Effect.option);
    const handle = Option.match(meResult, {
      onNone: () => UNKNOWN_HANDLE,
      onSome: (me) => me.userHandle,
    });

    yield* credStore.save(credentialKey(endpoint), handle, {
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      expires_at: token.expires_at,
    });

    return Option.map(meResult, (me): LoginIdentity => ({
      handle: me.userHandle,
      email: me.email,
    }));
  });

const loopbackLoginAttempt = (endpoint: HttpRegistryEndpoint, newAccount: boolean) =>
  Effect.scoped(
    Effect.gen(function* () {
      const authClient = yield* AuthClient;
      const credStore = yield* CredentialStore;
      const presenter = yield* AuthLoginPresenter;
      const interaction = yield* DeviceLoginInteraction;
      const registryHost = new URL(endpoint.href).host;

      if (!credStore.allowsPersistedCredentials) {
        return yield* makePersistedCredentialsUnsupportedError(endpoint.href);
      }

      const verifier = makePkceVerifier();
      const challenge = makePkceChallenge(verifier);
      const state = makeOAuthState();
      const server = yield* startLoopbackServer(state);
      const authorizeUrl = authClient.buildAuthorizeUrl(endpoint, {
        challenge,
        expiresAt: DateTime.addDuration(yield* DateTime.now, LOOPBACK_TIMEOUT),
        state,
        redirectUri: server.redirectUri,
        ...(newAccount ? { prompt: "create" as const } : {}),
      });

      const browserOpened = yield* interaction.openBrowser(authorizeUrl);

      const callback = yield* (
        presenter
          .awaitHuman(
            {
              _tag: "LoopbackLogin",
              endpoint,
              registryHost,
              authorizeUrl,
              redirectUri: server.redirectUri,
              expiresAtMs: (yield* Clock.currentTimeMillis) + Duration.toMillis(LOOPBACK_TIMEOUT),
              browserOpened,
            },
            server.awaitCallback(Duration.toMillis(LOOPBACK_TIMEOUT)),
          )
          // Browser sign-in has nothing to resume: the local server closes with
          // this scope, so stopping the wait ends the attempt and changes nothing.
          .pipe(
            Effect.catchTag("AuthInteractionAbandoned", () =>
              Effect.fail(
                new RegistryAccessFailed({
                  category: "auth",
                  detail: "Browser sign-in was stopped. No credentials were changed.",
                  suggestions: [
                    { description: "Try browser sign-in again.", cmd: loginCommand(endpoint.href) },
                    {
                      description: "Sign in with a code on a remote or headless machine.",
                      cmd: loginCommand(endpoint.href, "--device-code"),
                    },
                  ],
                }),
              ),
            ),
          )
      );
      const expectedIssuer = authClient.getAuthorizationIssuer(endpoint);
      if (callback.iss !== expectedIssuer) {
        return yield* new LoopbackCallbackRejected({
          reason: "invalid_callback",
          message: "Authorization callback issuer did not match.",
        });
      }

      const identity = yield* presenter.withProgress(
        { _tag: "CompletingSignIn", registryHost },
        () =>
          Effect.gen(function* () {
            const token = yield* authClient.exchangePkceCode(endpoint, {
              code: callback.code,
              verifier,
              redirectUri: server.redirectUri,
            });
            return yield* persistLoginCredentials(endpoint, token);
          }),
      );
      yield* server.complete;
      return makeLoginResult(endpoint.href, identity);
    }),
  );

/** One attached wait may replace its expired transaction, with a new listener and PKCE state. */
export const runLoopbackLogin = (
  endpoint: HttpRegistryEndpoint,
  options: { readonly newAccount?: boolean } = {},
) =>
  loopbackLoginAttempt(endpoint, options.newAccount ?? false).pipe(
    Effect.catchTag("LoopbackLoginFallback", (error) =>
      error.reason === "timeout"
        ? Effect.gen(function* () {
            yield* (yield* AuthLoginPresenter).noteBrowserSignInRestarted();
            return yield* loopbackLoginAttempt(endpoint, options.newAccount ?? false);
          })
        : Effect.fail(error),
    ),
  );
