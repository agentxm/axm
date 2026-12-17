import { HumanHandoffActionSchema } from "@agentxm/registry-protocol/unstable/human-handoff";
/**
 * Shared device-code login flow for auth commands and guards.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Context from "effect/Context";
import * as Layer from "effect/Layer";

import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { HttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { credentialKey } from "../credentials/credential-key.js";
import {
  DeviceAuthorizationPending,
  DeviceLoginCodeExpired,
  RegistryAccessFailed,
  type DeviceWaitEnded,
} from "./errors.js";

import { AuthClient } from "./auth-client.js";
import {
  CredentialStore,
  makePersistedCredentialsUnsupportedError,
} from "../credentials/credential-store.js";
import { loginCommand, makeLoginResult, type LoginIdentity } from "./login-output.js";
import { AuthLoginPresenter } from "./login-presenter.js";
import type { NormalizedTokenResponse } from "./oauth-contract.js";
import { PendingDeviceLoginStore, type PendingDeviceLogin } from "./pending-device-login-store.js";

// -----------------------------------------------------------------------------
// DeviceLoginInteraction service — platform integration abstraction
// -----------------------------------------------------------------------------

export interface DeviceLoginInteractionService {
  readonly openBrowser: (url: string) => Effect.Effect<boolean>;
  readonly copyToClipboard: (text: string) => Effect.Effect<boolean>;
}

export class DeviceLoginInteraction extends Context.Service<
  DeviceLoginInteraction,
  DeviceLoginInteractionService
>()("@agentxm/registry-access/authentication/device-login/DeviceLoginInteraction") {}

// -----------------------------------------------------------------------------
// Test layer factory
// -----------------------------------------------------------------------------

export interface DeviceLoginInteractionTestState {
  readonly openBrowserCalls: Array<string>;
  readonly copyToClipboardCalls: Array<string>;
}

/**
 * Record browser and clipboard requests. Unconfigured actions return false.
 *
 * @example
 * ```ts
 * import { DeviceLoginInteractionTest } from "@agentxm/registry-access/testing"
 *
 * const { layer, state } = DeviceLoginInteractionTest()
 * ```
 */
export const DeviceLoginInteractionTest = (overrides?: Partial<DeviceLoginInteractionService>) => {
  const state: DeviceLoginInteractionTestState = {
    openBrowserCalls: [],
    copyToClipboardCalls: [],
  };

  const layer = Layer.succeed(DeviceLoginInteraction, {
    openBrowser: (url) =>
      Effect.gen(function* () {
        state.openBrowserCalls.push(url);
        return yield* overrides?.openBrowser?.(url) ?? Effect.succeed(false);
      }),
    copyToClipboard: (text) =>
      Effect.gen(function* () {
        state.copyToClipboardCalls.push(text);
        return yield* overrides?.copyToClipboard?.(text) ?? Effect.succeed(false);
      }),
  } satisfies DeviceLoginInteractionService);

  return { layer, state };
};

// -----------------------------------------------------------------------------
// Device login orchestration
// -----------------------------------------------------------------------------

const UNKNOWN_HANDLE = normalizeHandle("@unknown");

/** What an expired code says, whether the wait or a later resume found it expired. */
const CODE_EXPIRED = "That code expired. Run axm login to get a new one.";

/**
 * The whole minutes a pending code is still good for, as a stopped wait says
 * it. A code with less than a minute left still counts as one.
 */
const wholeMinutesLeft = (remainingSeconds: number): number =>
  Math.max(1, Math.floor(remainingSeconds / 60));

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

export interface RunDeviceLoginOptions {
  readonly openBrowser?: boolean;
  readonly restart?: boolean;
  readonly timeoutSeconds?: number;
}

export interface ResumeDeviceLoginOptions {
  readonly timeoutSeconds?: number;
  /**
   * What the invocation that started this sign-in already did for the person,
   * so the wait says whether a browser is open. A resume of an earlier
   * invocation opened none.
   */
  readonly sideEffects?: DeviceHandoffSideEffects;
  /**
   * The pending record this invocation just started or re-emitted, when
   * nothing that waits on another process or person ran since. Without it the
   * wait reads the pending store itself.
   */
  readonly prepared?: PendingDeviceLogin;
}

const DeviceLoginActionSchema = Schema.Struct({
  ...HumanHandoffActionSchema.fields,
  fallbackUrl: Schema.String,
  code: Schema.String,
});

export const DeviceLoginPendingResultSchema = Schema.Struct({
  status: Schema.Literal("pending-human"),
  blockedOn: Schema.Literal("human"),
  retryable: Schema.Literal(true),
  flow: Schema.Literals(["started", "re-emitted"]),
  registryHost: Schema.String,
  verificationUri: Schema.String,
  verificationUriComplete: Schema.String,
  userCode: Schema.String,
  expiresAt: Schema.String,
  interval: Schema.Number,
  resume: Schema.String,
  action: DeviceLoginActionSchema,
});

export type DeviceLoginPendingResult = typeof DeviceLoginPendingResultSchema.Type;

/**
 * The side effect that makes a device handoff easy to complete: the
 * verification page in a browser where one may open. What it achieved travels
 * with the handoff so the terminal can say so. Nothing reaches the clipboard
 * unless the person asks for it during the wait.
 */
export interface DeviceHandoffSideEffects {
  readonly browserOpened: boolean;
}

const openDeviceHandoff = (
  handoff: { readonly verificationUriComplete: string },
  options: RunDeviceLoginOptions,
): Effect.Effect<DeviceHandoffSideEffects, never, DeviceLoginInteraction> =>
  Effect.gen(function* () {
    const interaction = yield* DeviceLoginInteraction;
    const browserOpened =
      (options.openBrowser ?? true)
        ? yield* interaction.openBrowser(handoff.verificationUriComplete)
        : false;
    return { browserOpened };
  });

const resumeCommand = (registryUrl: string) =>
  loginCommand(registryUrl, "--device-code --wait-for-human 300 --json");

const makePendingResult = (
  pending: PendingDeviceLogin,
  flow: DeviceLoginPendingResult["flow"] = "started",
): DeviceLoginPendingResult => {
  const registryHost = new URL(pending.registryUrl).host;
  const expiresAt = DateTime.formatIso(pending.expiresAt);
  const resume = resumeCommand(pending.registryUrl);
  return {
    status: "pending-human",
    blockedOn: "human",
    retryable: true,
    flow,
    registryHost,
    verificationUri: pending.verificationUri,
    verificationUriComplete: pending.verificationUriComplete,
    userCode: pending.userCode,
    expiresAt,
    interval: pending.interval,
    resume,
    action: {
      kind: "open-url",
      purpose: "login",
      requestRef: pending.verificationUriComplete,
      registryUrl: pending.registryUrl,
      intervalSeconds: pending.interval,
      url: pending.verificationUriComplete,
      fallbackUrl: pending.verificationUri,
      code: pending.userCode,
      expiresAt,
      resume,
    },
  };
};

/**
 * Start a device sign-in, or re-emit the one already pending for this
 * Registry, and hand back the pending record alongside the result.
 *
 * `observed` is this invocation's own read of the pending store, taken with
 * nothing in between that waits on another process or person; without it the
 * store is read here. Expiry, restart, re-emission and the conflict with
 * another Registry are decided on whichever value is used.
 */
export const startDeviceLogin = (
  endpoint: HttpRegistryEndpoint,
  options: {
    readonly restart?: boolean;
    readonly observed?: Option.Option<PendingDeviceLogin>;
  } = {},
) =>
  Effect.gen(function* () {
    const authClient = yield* AuthClient;
    const credStore = yield* CredentialStore;
    const pendingStore = yield* PendingDeviceLoginStore;
    const presenter = yield* AuthLoginPresenter;
    const registryHost = new URL(endpoint.href).host;

    if (!credStore.allowsPersistedCredentials) {
      return yield* makePersistedCredentialsUnsupportedError(endpoint.href);
    }

    const existing = options.observed ?? (yield* pendingStore.load());
    if (Option.isSome(existing)) {
      const expired = yield* DateTime.isPast(existing.value.expiresAt);
      if (expired || options.restart === true) {
        yield* pendingStore.clear();
      } else if (existing.value.registryUrl === credentialKey(endpoint)) {
        return { result: makePendingResult(existing.value, "re-emitted"), pending: existing.value };
      } else {
        return yield* new RegistryAccessFailed({
          category: "conflict",
          detail: `A sign-in for ${new URL(existing.value.registryUrl).host} is already pending.`,
          suggestions: [
            {
              description: "Finish the pending sign-in before starting another.",
              cmd: resumeCommand(existing.value.registryUrl),
            },
            {
              description: "Replace the pending sign-in intentionally.",
              cmd: loginCommand(endpoint.href, "--device-code --restart --json"),
            },
          ],
        });
      }
    }

    const deviceFlow = yield* presenter.withProgress(
      { _tag: "StartingDeviceAuthorization", registryHost },
      () => authClient.initiateDeviceFlow(endpoint),
    );

    const pending: PendingDeviceLogin = {
      version: 3,
      registryUrl: credentialKey(endpoint),
      deviceCode: deviceFlow.device_code,
      userCode: deviceFlow.user_code,
      verificationUri: deviceFlow.verification_uri,
      verificationUriComplete: deviceFlow.verification_uri_complete,
      interval: deviceFlow.interval,
      expiresAt: DateTime.add(yield* DateTime.now, { seconds: deviceFlow.expires_in }),
    };
    yield* pendingStore.save(pending);
    return { result: makePendingResult(pending), pending };
  });

export const initiateDeviceLogin = (
  endpoint: HttpRegistryEndpoint,
  options: Pick<RunDeviceLoginOptions, "restart"> = {},
) => startDeviceLogin(endpoint, options).pipe(Effect.map(({ result }) => result));

const pendingLoginNotFound = (endpoint: HttpRegistryEndpoint) =>
  new RegistryAccessFailed({
    category: "not_found",
    detail: "No pending sign-in was found.",
    suggestions: [
      {
        description: "Start a sign-in first.",
        cmd: loginCommand(endpoint.href, "--device-code --json"),
      },
    ],
  });

export const resumeDeviceLogin = (
  endpoint: HttpRegistryEndpoint,
  options: ResumeDeviceLoginOptions = {},
) =>
  Effect.gen(function* () {
    const authClient = yield* AuthClient;
    const credStore = yield* CredentialStore;
    const pendingStore = yield* PendingDeviceLoginStore;
    const presenter = yield* AuthLoginPresenter;
    const registryHost = new URL(endpoint.href).host;

    if (!credStore.allowsPersistedCredentials) {
      return yield* makePersistedCredentialsUnsupportedError(endpoint.href);
    }

    const loaded =
      options.prepared === undefined ? yield* pendingStore.load() : Option.some(options.prepared);
    if (Option.isNone(loaded)) return yield* pendingLoginNotFound(endpoint);
    const pending = loaded.value;
    if (pending.registryUrl !== credentialKey(endpoint)) {
      return yield* new RegistryAccessFailed({
        category: "conflict",
        detail: `The pending sign-in belongs to ${new URL(pending.registryUrl).host}, not ${registryHost}.`,
        suggestions: [
          {
            description: "Resume with the registry that started the sign-in.",
            cmd: resumeCommand(pending.registryUrl),
          },
        ],
      });
    }

    if (yield* DateTime.isPast(pending.expiresAt)) {
      yield* pendingStore.clear();
      return yield* new RegistryAccessFailed({
        category: "auth_expired",
        detail: CODE_EXPIRED,
        suggestions: [
          {
            description: "Get a new sign-in code.",
            cmd: loginCommand(endpoint.href, "--device-code --json"),
          },
        ],
      });
    }

    const polling = authClient.pollDeviceToken(endpoint, pending.deviceCode, pending.interval);
    // The sign-in itself is untouched by how the terminal stopped waiting, so
    // both endings resolve to the same pending outcome and the same resume.
    const stillPending = (waitEnded: DeviceWaitEnded) =>
      Effect.gen(function* () {
        const action = makePendingResult(pending).action;
        const secondsLeft = Duration.toSeconds(
          DateTime.distance(yield* DateTime.now, pending.expiresAt),
        );
        return yield* new DeviceAuthorizationPending({
          waitEnded,
          minutesLeft: wholeMinutesLeft(secondsLeft),
          registryUrl: pending.registryUrl,
          intervalSeconds: pending.interval,
          verificationUri: action.fallbackUrl,
          verificationUriComplete: action.url,
          userCode: action.code,
          expiresAt: action.expiresAt,
          resume: action.resume,
        });
      });
    // The wait ends at whichever comes first: the requested bound or the
    // code's own expiry. Reaching the expiry is terminal, not a pending wait.
    const remainingSeconds = Math.max(
      0,
      Math.ceil(Duration.toSeconds(DateTime.distance(yield* DateTime.now, pending.expiresAt))),
    );
    const waitSeconds = options.timeoutSeconds;
    const boundedPolling =
      waitSeconds === undefined
        ? polling
        : polling.pipe(
            Effect.timeoutOrElse({
              duration: Duration.seconds(Math.min(waitSeconds, remainingSeconds)),
              orElse: (): Effect.Effect<
                never,
                DeviceAuthorizationPending | DeviceLoginCodeExpired
              > =>
                waitSeconds < remainingSeconds
                  ? stillPending({ _tag: "Elapsed", seconds: waitSeconds })
                  : Effect.fail(new DeviceLoginCodeExpired()),
            }),
          );

    const token = yield* presenter
      .awaitHuman(
        {
          _tag: "DeviceLogin",
          registryHost,
          verificationUriComplete: pending.verificationUriComplete,
          verificationUri: pending.verificationUri,
          userCode: pending.userCode,
          expiresAtMs: DateTime.toEpochMillis(pending.expiresAt),
          browserOpened: options.sideEffects?.browserOpened ?? false,
        },
        boundedPolling,
      )
      .pipe(
        // Stopping the wait is not a denial: the code is still live and the
        // stored sign-in is left exactly where it was.
        Effect.catchTag("AuthInteractionAbandoned", () => stillPending({ _tag: "Stopped" })),
        Effect.catchTag("DeviceLoginCodeExpired", (error) =>
          pendingStore.clear().pipe(
            Effect.flatMap(() =>
              Effect.fail(
                new RegistryAccessFailed({
                  category: "auth_expired",
                  detail: CODE_EXPIRED,
                  suggestions: [
                    {
                      description: "Get a new sign-in code.",
                      cmd: loginCommand(endpoint.href, "--device-code --json"),
                    },
                  ],
                  cause: error,
                }),
              ),
            ),
          ),
        ),
        Effect.catchTag("DeviceLoginDenied", (error) =>
          pendingStore.clear().pipe(
            Effect.flatMap(() =>
              Effect.fail(
                new RegistryAccessFailed({
                  category: "auth_denied",
                  detail: "Sign-in canceled in the browser. Nothing changed.",
                  suggestions: [
                    {
                      description: "Start a new sign-in when ready.",
                      cmd: loginCommand(endpoint.href, "--device-code --json"),
                    },
                  ],
                  cause: error,
                }),
              ),
            ),
          ),
        ),
      );

    yield* pendingStore.clear();
    const identity = yield* presenter.withProgress(
      { _tag: "SavingCredentials", registryHost },
      () => persistLoginCredentials(endpoint, token),
    );

    return makeLoginResult(endpoint.href, identity);
  });

/**
 * Start a device sign-in, open its handoff and wait for approval, replacing an
 * expired code once.
 *
 * `observed` is the caller's own read of the pending store, taken with nothing
 * in between that waits on another process or person; only the first attempt
 * uses it. An attempt that opens no browser waits on the record it started;
 * one that opens a browser reads the store again after the handoff.
 */
export const runDeviceLogin = (
  endpoint: HttpRegistryEndpoint,
  options: RunDeviceLoginOptions = {},
  observed?: Option.Option<PendingDeviceLogin>,
) => {
  const attempt = (restart: boolean, observation?: Option.Option<PendingDeviceLogin>) =>
    Effect.gen(function* () {
      const started = yield* startDeviceLogin(endpoint, {
        restart,
        ...(observation === undefined ? {} : { observed: observation }),
      });
      const sideEffects = yield* openDeviceHandoff(started.result, options);
      return yield* resumeDeviceLogin(endpoint, {
        sideEffects,
        ...(options.timeoutSeconds === undefined ? {} : { timeoutSeconds: options.timeoutSeconds }),
        // A browser handoff runs another process, so the wait reads the store again.
        ...(options.openBrowser === false ? { prepared: started.pending } : {}),
      });
    });
  return attempt(options.restart ?? false, observed).pipe(
    Effect.catchIf(
      (error) => error instanceof RegistryAccessFailed && error.category === "auth_expired",
      () =>
        Effect.gen(function* () {
          yield* (yield* AuthLoginPresenter).noteDeviceCodeReplaced();
          return yield* attempt(true);
        }),
    ),
  );
};
