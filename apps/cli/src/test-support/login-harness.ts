/**
 * Sign-in harness for the login specifications.
 *
 * Composes the real login presenter over a captured renderer with in-memory
 * stand-ins for the registry's authorization endpoints, the credential store,
 * the pending device sign-in store, and the browser/clipboard interaction. A
 * specification chooses whether a valid session already exists and which
 * output and interactivity mode the command runs in, then reads the rendered
 * documents, the stored credentials, and the recorded prompt as evidence.
 */

import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { credentialKey } from "@agentxm/registry-access/credentials";
import { RegistryContextTest } from "@agentxm/registry-client/testing";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import {
  AuthClientTest,
  DeviceLoginInteractionTest,
  CredentialStoreTest,
  PendingDeviceLoginStoreTest,
} from "@agentxm/registry-access/testing";
import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions";
import {
  AuthLoginPresenter,
  type MeResponse,
  type SessionReplacementDecision,
} from "@agentxm/registry-access/authentication";
import { CredentialStore } from "@agentxm/registry-access/credentials";
import { AuthLoginPresenterLive } from "../auth-login-presenter.js";
import { TestFlagsLayer } from "../cli-flags/index.js";
import { makeTestScreen } from "./test-screen.js";

export const LOGIN_REGISTRY_URL = "https://registry.agentxm.ai";
export const LOGIN_REGISTRY_HOST = "registry.agentxm.ai";
export const EXISTING_HANDLE = normalizeHandle("@alice");
export const EXISTING_ACCESS_TOKEN = "axm_ses_existing";
const NEW_ACCESS_TOKEN = "axm_ses_new";
export const DEVICE_USER_CODE = "ABCD-1234";

export interface LoginSpecContextOptions {
  /** Render through the machine (JSON) renderer instead of the human one. */
  readonly machine?: boolean;
  readonly flags?: {
    readonly nonInteractive?: boolean;
    readonly json?: boolean;
  };
  /** Whether a session the registry still accepts is already stored. */
  readonly validSession?: boolean;
  /**
   * How the person answers the one question a still-valid session raises.
   * Omit it when the specification asserts that nothing was asked.
   */
  readonly sessionReplacement?: SessionReplacementDecision;
}

export const makeLoginSpecContext = (options: LoginSpecContextOptions = {}) => {
  const renderer = makeTestScreen({ machine: options.machine === true });
  const identity: MeResponse = {
    userHandle: EXISTING_HANDLE,
    email: null,
    tokenType: "session",
    authority: "account" as const,
    permissions: null,
    resourceRestrictions: null,
    expiresAt: null,
    approvedAt: null,
    trustedPublisher: null,
  };
  const deviceFlowStarts: Array<string> = [];
  const authClient = AuthClientTest({
    initiateDeviceFlow: () =>
      Effect.sync(() => {
        deviceFlowStarts.push("dc-123");
        return {
          device_code: "dc-123",
          user_code: DEVICE_USER_CODE,
          verification_uri: "https://agentxm.ai/device",
          verification_uri_complete: `https://agentxm.ai/device?user_code=${DEVICE_USER_CODE}`,
          interval: 5,
          expires_in: 900,
        };
      }),
    pollDeviceToken: () =>
      Effect.succeed({
        access_token: NEW_ACCESS_TOKEN,
        refresh_token: "axm_ref_new",
        expires_at: DateTime.makeUnsafe("2099-06-01T00:00:00Z"),
      }),
    getMe: () => Effect.succeed(identity),
  });
  const credentialStore =
    options.validSession === true
      ? CredentialStoreTest({
          initialData: {
            version: 1,
            registries: {
              [LOGIN_REGISTRY_URL]: {
                accounts: {
                  [EXISTING_HANDLE]: {
                    access_token: EXISTING_ACCESS_TOKEN,
                    refresh_token: "axm_ref_existing",
                    expires_at: DateTime.makeUnsafe("2099-01-01T00:00:00Z"),
                    active: true,
                  },
                },
              },
            },
          },
        })
      : CredentialStoreTest();

  // The renderer-backed presenter keeps every wording assertion observing the
  // real CLI output; only the one question a person answers is decided here.
  const sessionReplacementPrompts: Array<true> = [];
  const interaction = DeviceLoginInteractionTest();
  const basePresenter = Layer.provide(
    AuthLoginPresenterLive,
    Layer.mergeAll(renderer.layer, interaction.layer),
  );
  const presenter =
    options.sessionReplacement === undefined
      ? basePresenter
      : Layer.provide(
          Layer.effect(
            AuthLoginPresenter,
            Effect.gen(function* () {
              const base = yield* AuthLoginPresenter;
              return {
                ...base,
                confirmSessionReplacement: () => {
                  sessionReplacementPrompts.push(true);
                  return Effect.succeed(options.sessionReplacement ?? "replace");
                },
              };
            }),
          ),
          basePresenter,
        );

  const layer = Layer.mergeAll(
    NodeServices.layer,
    renderer.layer,
    presenter,
    interaction.layer,
    TestFlagsLayer({
      nonInteractive: options.flags?.nonInteractive ?? false,
      json: options.flags?.json ?? options.machine === true,
    }),
    credentialStore,
    PendingDeviceLoginStoreTest(),
    authClient,
    RegistryContextTest(LOGIN_REGISTRY_URL),
  );

  return {
    layer,
    provide: Effect.provide(layer),
    rendererState: renderer.state,
    /** The scope sets of every device sign-in the command asked the registry to start. */
    deviceFlowStarts,
    /** Every replace-a-valid-session question the command actually asked. */
    sessionReplacementPrompts,
    /** The access token the store holds for the registry after the command ran. */
    storedAccessToken: Effect.gen(function* () {
      const store = yield* CredentialStore;
      const stored = yield* store.load(
        credentialKey(decodeHttpRegistryEndpointSync(LOGIN_REGISTRY_URL)),
      );
      return stored._tag === "Some" ? stored.value.access_token : undefined;
    }).pipe(Effect.provide(layer)),
  };
};
