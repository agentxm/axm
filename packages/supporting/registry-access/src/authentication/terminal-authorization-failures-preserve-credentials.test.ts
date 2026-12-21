import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import * as TestClock from "effect/testing/TestClock";

import { CredentialStore } from "../credentials/credential-store.js";
import { initiateDeviceLogin, resumeDeviceLogin } from "./device-login.js";
import { DeviceLoginCodeExpired, DeviceLoginDenied } from "./errors.js";
import { PendingDeviceLoginStore } from "./pending-device-login-store.js";
import {
  authCredentialFile,
  authExpiry,
  authFailureCategory,
  authHandle,
  makeAuthPorts,
  authEndpoint,
  authKey,
  otherAuthKey,
} from "./test-support/test-helpers.js";

describe("Terminal authorization failure", () => {
  it.effect("expiry reached before the requested wait bound is terminal", () => {
    const { layer } = makeAuthPorts({
      auth: { pollDeviceToken: () => Effect.never },
    });
    return Effect.gen(function* () {
      yield* initiateDeviceLogin(authEndpoint);
      // The code lives 900 seconds; the caller asked to wait for 1,800.
      const waiting = yield* resumeDeviceLogin(authEndpoint, { timeoutSeconds: 1800 }).pipe(
        Effect.flip,
        Effect.forkChild,
      );
      yield* TestClock.adjust("901 seconds");
      const error = yield* Fiber.join(waiting);

      expect(authFailureCategory(error)).toBe("auth_expired");
      expect(Option.isNone(yield* (yield* PendingDeviceLoginStore).load())).toBe(true);
      expect(Option.isNone(yield* (yield* CredentialStore).load(authKey))).toBe(true);
    }).pipe(Effect.provide(layer));
  });

  for (const outcome of ["denied", "expired-at-registry", "expired-locally"] as const) {
    it.effect(outcome, () => {
      const { layer } = makeAuthPorts({
        credentials: authCredentialFile,
        auth: {
          pollDeviceToken: () =>
            Effect.fail(
              outcome === "denied" ? new DeviceLoginDenied() : new DeviceLoginCodeExpired(),
            ),
        },
      });
      return Effect.gen(function* () {
        const credentials = yield* CredentialStore;
        // Start with no selected session so sign-in may initiate; keep the
        // other Registry as the preservation witness.
        yield* credentials.clear(authKey);
        yield* initiateDeviceLogin(authEndpoint);
        yield* credentials.save(authKey, authHandle, {
          access_token: "existing-access",
          refresh_token: "existing-refresh",
          expires_at: authExpiry,
        });
        const before = yield* credentials.load(authKey);
        const otherBefore = yield* credentials.load(otherAuthKey);

        if (outcome === "expired-locally") yield* TestClock.adjust("901 seconds");
        const error = yield* resumeDeviceLogin(authEndpoint).pipe(Effect.flip);

        expect(authFailureCategory(error)).toBe(
          outcome === "denied" ? "auth_denied" : "auth_expired",
        );
        expect(Option.isNone(yield* (yield* PendingDeviceLoginStore).load())).toBe(true);
        expect(yield* credentials.load(authKey)).toEqual(before);
        expect(yield* credentials.load(otherAuthKey)).toEqual(otherBefore);
      }).pipe(Effect.provide(layer));
    });
  }
});
