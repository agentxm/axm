import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { CredentialStore } from "../credentials/credential-store.js";
import { login } from "./login.js";
import type { SessionReplacementDecision } from "./login-presenter.js";
import {
  authCredentialFile,
  authEmail,
  authRegistry,
  authRegistryHost,
  deviceLoginRequest,
  makeAuthPorts,
  authSelectedRegistry,
  authKey,
} from "./test-support/test-helpers.js";

/** A valid session for the selected Registry, and the ports one mode composes. */
const ports = (options: {
  readonly machineOutput: boolean;
  readonly sessionReplacement?: SessionReplacementDecision;
}) =>
  makeAuthPorts({
    credentials: authCredentialFile,
    presenter: {
      ...(options.sessionReplacement === undefined
        ? {}
        : {
            confirmSessionReplacement: () =>
              Effect.succeed<SessionReplacementDecision>(options.sessionReplacement ?? "replace"),
          }),
    },
  });

const storedAccessToken = Effect.gen(function* () {
  const stored = yield* (yield* CredentialStore).load(authKey);
  return Option.map(stored, (credentials) => credentials.access_token);
});

describe("Login preapproval over a valid session", () => {
  it.effect(
    "unattended machine output without preapproval reports one account and starts no browser",
    () => {
      const context = ports({ machineOutput: true });
      return Effect.gen(function* () {
        const before = yield* storedAccessToken;
        const outcome = yield* login(deviceLoginRequest(), authSelectedRegistry);

        expect(outcome).toEqual({
          _tag: "SessionRetained",
          registryHost: authRegistryHost,
          handle: "@alice",
        });
        expect(yield* storedAccessToken).toEqual(before);
        expect(context.deviceAuthorizations).toEqual([]);
        expect(context.deviceInteractionState.openBrowserCalls).toEqual([]);
      }).pipe(Effect.provide(context.layer));
    },
  );

  it.effect("an interactive session with preapproval signs in again without asking", () => {
    const context = ports({ machineOutput: false, sessionReplacement: "replace" });
    return Effect.gen(function* () {
      const outcome = yield* login(
        deviceLoginRequest({ yes: true, unattended: false, canAsk: true, machineOutput: false }),
        authSelectedRegistry,
      );

      expect(context.presenterState.sessionReplacementPrompts).toEqual([]);
      expect(context.presenterState.existingSessions).toEqual(["@alice"]);
      expect(context.deviceAuthorizations).toHaveLength(1);
      expect(yield* storedAccessToken).toEqual(Option.some("fixture-new-access"));
      expect(outcome).toMatchObject({
        _tag: "SignedIn",
        result: {
          status: "logged-in",
          registryHost: authRegistryHost,
          handle: "@alice",
          email: authEmail,
        },
      });
    }).pipe(Effect.provide(context.layer));
  });

  it.effect("machine output with preapproval signs in again and reports the new session", () => {
    const context = ports({ machineOutput: true });
    return Effect.gen(function* () {
      const outcome = yield* login(
        deviceLoginRequest({
          yes: true,
          unattended: false,
          canAsk: true,
          waitForHumanSeconds: 300,
        }),
        authSelectedRegistry,
      );

      expect(context.deviceAuthorizations).toHaveLength(1);
      expect(yield* storedAccessToken).toEqual(Option.some("fixture-new-access"));
      expect(outcome).toMatchObject({
        _tag: "SignedIn",
        result: {
          status: "logged-in",
          registryHost: authRegistryHost,
          handle: "@alice",
          email: authEmail,
        },
      });
    }).pipe(Effect.provide(context.layer));
  });

  it.effect(
    "a non-interactive session with preapproval starts a device sign-in and hands approval to a person",
    () => {
      const context = ports({ machineOutput: true });
      return Effect.gen(function* () {
        const outcome = yield* login(deviceLoginRequest({ yes: true }), authSelectedRegistry);

        expect(context.deviceAuthorizations).toHaveLength(1);
        expect(outcome).toMatchObject({
          _tag: "PendingApproval",
          result: {
            status: "pending-human",
            userCode: "ABCD-1234",
            resume: `axm login --registry ${authRegistry} --device-code --wait-for-human 300 --json`,
          },
        });
        // The existing session stays until the pending sign-in is approved.
        expect(yield* storedAccessToken).toEqual(Option.some("fixture-stored-access"));
      }).pipe(Effect.provide(context.layer));
    },
  );

  it.effect(
    "machine output without preapproval keeps the session even from an interactive terminal",
    () => {
      const context = ports({ machineOutput: true, sessionReplacement: "replace" });
      return Effect.gen(function* () {
        const outcome = yield* login(
          deviceLoginRequest({ unattended: false, canAsk: true }),
          authSelectedRegistry,
        );

        expect(outcome).toEqual({
          _tag: "SessionRetained",
          registryHost: authRegistryHost,
          handle: "@alice",
        });
        expect(context.presenterState.sessionReplacementPrompts).toEqual([]);
        expect(context.deviceAuthorizations).toEqual([]);
      }).pipe(Effect.provide(context.layer));
    },
  );

  it.effect("an interactive session without preapproval asks before replacing the session", () => {
    const context = ports({ machineOutput: false, sessionReplacement: "keep" });
    return Effect.gen(function* () {
      const outcome = yield* login(
        deviceLoginRequest({ unattended: false, canAsk: true, machineOutput: false }),
        authSelectedRegistry,
      );

      expect(context.presenterState.sessionReplacementPrompts).toEqual([true]);
      expect(context.presenterState.existingSessions).toEqual(["@alice"]);
      expect(context.deviceAuthorizations).toEqual([]);
      expect(outcome).toEqual({
        _tag: "SessionRetained",
        registryHost: authRegistryHost,
        handle: "@alice",
      });
      expect(yield* storedAccessToken).toEqual(Option.some("fixture-stored-access"));
    }).pipe(Effect.provide(context.layer));
  });
});
