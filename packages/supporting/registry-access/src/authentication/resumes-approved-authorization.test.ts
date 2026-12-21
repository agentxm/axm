import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { CredentialStore } from "../credentials/credential-store.js";
import { currentToken } from "./identity.js";
import { login } from "./login.js";
import { PendingDeviceLoginStore } from "./pending-device-login-store.js";
import {
  authEmail,
  authRegistryHost,
  deviceLoginRequest,
  makeAuthPorts,
  resumeLoginRequest,
  authSelectedRegistry,
  authKey,
} from "./test-support/test-helpers.js";

describe("Approved authorization", () => {
  it.effect("uses the saved device code and exposes the new session afterward", () => {
    const ports = makeAuthPorts();
    return Effect.gen(function* () {
      yield* login(deviceLoginRequest(), authSelectedRegistry);
      const outcome = yield* login(resumeLoginRequest(), authSelectedRegistry);

      const stored = yield* (yield* CredentialStore).load(authKey);
      expect(Option.getOrThrow(stored)).toMatchObject({
        handle: "@alice",
        access_token: "fixture-new-access",
        refresh_token: "fixture-new-refresh",
      });
      expect(Option.isNone(yield* (yield* PendingDeviceLoginStore).load())).toBe(true);
      expect(ports.polledCodes).toEqual(["fixture-device-secret-1"]);
      expect(outcome).toEqual({
        _tag: "SignedIn",
        result: {
          status: "logged-in",
          registryHost: authRegistryHost,
          handle: "@alice",
          email: authEmail,
        },
      });

      // The established session is what a subsequent command presents.
      expect(yield* currentToken(authSelectedRegistry)).toBe("fixture-new-access");
    }).pipe(Effect.provide(ports.layer));
  });
});
