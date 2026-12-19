import {
  canPrompt,
  emitResult,
  Output,
  successDoc,
  QuestionCancelled,
} from "../../screen/index.js";

import { registryFlag, jsonFlag, nonInteractiveFlag } from "../../cli-flags/index.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Param, Command, Flag } from "effect/cli";

import {
  login,
  selectedRegistry,
  webOriginForRegistry,
  DeviceLoginPendingResultSchema,
  LoginResultSchema,
  type LoginOutcome,
} from "@agentxm/registry-access/authentication";

import { isCI } from "@agentxm/host-primitives";
import { waitForHumanOption } from "./wait-for-human.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import {
  preapprovalCapabilityFlag,
  withCommandCapabilities,
  type CommandCapabilities,
} from "../shared/command-capabilities.js";
import type { HttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { registryAction } from "../shared/registry-action.js";
import { recoverySwitch } from "@agentxm/workspace-kernel/operations";

import { coerceAuthFailure } from "../../feature-errors.js";
import { withRuntime } from "../../runtime.js";
import {
  pendingApprovalDoc,
  pendingDeviceSuggestions,
  loginSuccessDoc,
  loginSuccessSuggestions,
} from "./view.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { ExitCode } from "../../app-error/index.js";
import type { ResultVerdict } from "../../cli-runtime/result-completion.js";

export const LoginNoOpResultSchema = Schema.Struct({
  status: Schema.Literal("already-logged-in"),
  registryHost: Schema.String,
  handle: Schema.String,
});

type LoginNoOpResult = typeof LoginNoOpResultSchema.Type;

const loginCompletion = (outcome: LoginOutcome): ResultVerdict => ({
  outcome:
    outcome._tag === "PendingApproval"
      ? "pending-human"
      : outcome._tag === "SignedIn"
        ? "applied"
        : "no-op",
  exitCode: outcome._tag === "PendingApproval" ? ExitCode.AuthRequired : ExitCode.Success,
});

/** Deliver one terminal result after the login operation has settled. */
const emitLoginOutcome = (outcome: LoginOutcome, endpoint: HttpRegistryEndpoint) =>
  Effect.gen(function* () {
    if (outcome._tag === "SignedIn") {
      const suggestions = loginSuccessSuggestions(endpoint, webOriginForRegistry(endpoint));
      return yield* emitResult(
        outcome.result,
        LoginResultSchema,
        () => loginSuccessDoc(outcome.result, suggestions),
        { suggestions },
      );
    }
    if (outcome._tag === "PendingApproval") {
      return yield* emitResult(
        outcome.result,
        DeviceLoginPendingResultSchema,
        () => pendingApprovalDoc(outcome.result),
        {
          suggestions: pendingDeviceSuggestions(outcome.result),
        },
      );
    }
    const suggestions = [
      registryAction(endpoint, ["whoami"], "Check active account"),
      registryAction(endpoint, ["logout"], "Log out"),
      registryAction(endpoint, ["login"], "Sign in again with a different account", [
        recoverySwitch("--yes", true),
      ]),
    ];
    const result: LoginNoOpResult = {
      status: "already-logged-in",
      registryHost: outcome.registryHost,
      handle: outcome.handle,
    };
    return yield* emitResult(
      result,
      LoginNoOpResultSchema,
      () =>
        successDoc(`Already signed in to ${result.registryHost} as ${result.handle}`, {
          suggestions,
        }),
      {
        suggestions,
      },
    );
  });

/**
 * Login writes credentials directly; the one confirmation it can approve in
 * advance is replacing a session that is still valid.
 */
const loginCapabilities = {
  preview: false,
  preapproval: {
    purpose: "starting a new sign-in when a valid session already exists",
  },
  trust: [],
  inputs: "explicit-or-documented-defaults",
  effect: "credentials",
} satisfies CommandCapabilities;

export const handleLogin = Effect.fn("AuthLogin.handle")(
  function* (options: {
    readonly yes: boolean;
    readonly deviceCode: boolean;
    readonly newAccount?: boolean;
    readonly restart?: boolean;
    readonly waitForHumanSeconds?: number;
  }) {
    const registry = yield* selectedRegistry("Signing in");
    const machineOutput = Option.getOrElse(yield* jsonFlag, () => false);
    const canAsk = yield* canPrompt(yield* Output);
    const unattended =
      machineOutput || Option.getOrElse(yield* nonInteractiveFlag, () => false) || (yield* isCI);

    const outcome = yield* withLiveOperation(
      { name: `Sign in to ${registry.host}`, mode: "apply" },
      login(
        {
          yes: options.yes,
          deviceCode: options.deviceCode,
          newAccount: options.newAccount ?? false,
          restart: options.restart ?? false,
          ...(options.waitForHumanSeconds === undefined
            ? {}
            : { waitForHumanSeconds: options.waitForHumanSeconds }),
          canAsk,
          unattended,
          machineOutput,
        },
        registry,
      ),
      loginCompletion,
    );

    yield* emitLoginOutcome(outcome, registry.endpoint);
  },
  // A person who abandoned the replace-session question cancelled the command.
  Effect.catchTag("AuthInteractionAbandoned", (abandoned) =>
    Effect.fail(new QuestionCancelled({ message: abandoned.message })),
  ),
  Effect.mapError(coerceAuthFailure),
  Effect.asVoid,
);

const loginConfig = {
  registry: registryFlag,
  yes: preapprovalCapabilityFlag(loginCapabilities),
  deviceCode: Flag.Boolean("device-code").pipe(
    Param.withDescription("Sign in with a code; recommended for SSH and headless environments"),
    Param.withDefault(false),
  ),
  newAccount: Flag.Boolean("new-account").pipe(
    Param.withDescription("Open account creation when signing in with a browser"),
    Param.withDefault(false),
  ),
  waitForHuman: waitForHumanOption,
  restart: Flag.Boolean("restart").pipe(
    Param.withDescription(
      "Replace an existing pending device sign-in intentionally; only with --device-code",
    ),
    Param.withDefault(false),
  ),
} as const;

export const loginCommand = Command.make(
  "login",
  loginConfig,
  ({ yes, deviceCode, newAccount, waitForHuman, restart, registry }) =>
    handleLogin({
      yes,
      deviceCode,
      newAccount,
      restart,
      ...Option.match(waitForHuman, {
        onNone: () => ({}),
        onSome: (waitForHumanSeconds) => ({ waitForHumanSeconds }),
      }),
    }).pipe(withRuntime({ registry })),
).pipe(
  withArgvTracking(loginConfig),
  withCommandCapabilities(loginCapabilities),
  Command.withDescription("Sign in to a registry"),
  Command.withExamples([
    { command: "axm login", description: "Sign in with a local browser" },
    { command: "axm login --new-account", description: "Create an account in a local browser" },
    { command: "axm login --device-code", description: "Sign in from SSH or a headless machine" },
    {
      command: "axm login --device-code --wait-for-human 300 --json",
      description: "Start or resume sign-in with a code and wait up to 300 seconds",
    },
  ]),
);
