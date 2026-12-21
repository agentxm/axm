import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { CredentialStore } from "../credentials/credential-store.js";
import { initiateDeviceLogin, resumeDeviceLogin } from "./device-login.js";
import { login } from "./login.js";
import { PendingDeviceLoginStore } from "./pending-device-login-store.js";
import {
  authSelectedRegistry,
  authFailureCategory,
  makeAuthPorts,
  resumeLoginRequest,
  authEndpoint,
  otherAuthEndpoint,
  authKey,
  otherAuthKey,
} from "./test-support/test-helpers.js";

describe("Resume eligibility", () => {
  it.effect("refuses another Registry's pending authorization", () => {
    const ports = makeAuthPorts();
    return Effect.gen(function* () {
      yield* initiateDeviceLogin(authEndpoint);
      const pending = yield* PendingDeviceLoginStore;
      const before = yield* pending.load();

      const waited = yield* login(resumeLoginRequest(), {
        ...authSelectedRegistry,
        endpoint: otherAuthEndpoint,
        host: "other.example.test",
      }).pipe(Effect.flip);
      expect(authFailureCategory(waited)).toBe("conflict");
      const resumed = yield* resumeDeviceLogin(otherAuthEndpoint).pipe(Effect.flip);
      expect(authFailureCategory(resumed)).toBe("conflict");

      expect(yield* pending.load()).toEqual(before);
      expect(ports.deviceAuthorizations).toHaveLength(1);
      expect(Option.isNone(yield* (yield* CredentialStore).load(authKey))).toBe(true);
      expect(Option.isNone(yield* (yield* CredentialStore).load(otherAuthKey))).toBe(true);
      expect(ports.polledCodes).toEqual([]);
    }).pipe(Effect.provide(ports.layer));
  });
});
