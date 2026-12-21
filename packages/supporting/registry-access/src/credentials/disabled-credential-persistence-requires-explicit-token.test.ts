import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { CredentialStore } from "./credential-store.js";
import { AuthTokenPolicyRequired } from "../authentication/errors.js";
import { currentToken } from "../authentication/identity.js";
import { login } from "../authentication/login.js";
import { PendingDeviceLoginStore } from "../authentication/pending-device-login-store.js";
import {
  authCredentialFile,
  deviceLoginRequest,
  makeAuthPorts,
  authSelectedRegistry,
  authKey,
} from "../authentication/test-support/test-helpers.js";
import { WorkloadTokenSource } from "./schema.js";

describe("Disabled credential persistence", () => {
  it.effect("requires explicit credentials and does not start a persistent sign-in", () => {
    const ports = makeAuthPorts({
      credentials: authCredentialFile,
      allowsPersistedCredentials: false,
      workload: {
        tokenFor: (_identity, endpoint) =>
          Effect.succeed(
            new WorkloadTokenSource({
              token: "fixture-workload-token",
              expires_at: DateTime.makeUnsafe("2099-01-01T00:00:00.000Z"),
              endpoint,
            }),
          ),
      },
    });
    return Effect.gen(function* () {
      const store = yield* CredentialStore;
      const before = yield* store.load(authKey);

      // Sign-in may not create a session it cannot persist.
      expect(
        yield* login(deviceLoginRequest(), authSelectedRegistry).pipe(Effect.flip),
      ).toBeInstanceOf(AuthTokenPolicyRequired);
      // A saved session may not be used either.
      expect(yield* currentToken(authSelectedRegistry).pipe(Effect.flip)).toBeInstanceOf(
        AuthTokenPolicyRequired,
      );

      expect(ports.deviceAuthorizations).toEqual([]);
      expect(Option.isNone(yield* (yield* PendingDeviceLoginStore).load())).toBe(true);
      expect(yield* store.load(authKey)).toEqual(before);

      // An explicitly supplied token is still accepted in the same environment.
      expect(
        yield* currentToken(authSelectedRegistry).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnvRecord({ AXM_TOKEN: "fixture-explicit-token" }),
          ),
        ),
      ).toBe("fixture-explicit-token");

      // So is a GitHub Actions identity, which needs no stored secret at all.
      expect(
        yield* currentToken(authSelectedRegistry).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnvRecord({
              ACTIONS_ID_TOKEN_REQUEST_URL: "https://actions.example.test/token?api-version=2.0",
              ACTIONS_ID_TOKEN_REQUEST_TOKEN: "fixture-request-token",
            }),
          ),
        ),
      ).toBe("fixture-workload-token");
      expect(yield* store.load(authKey)).toEqual(before);
    }).pipe(Effect.provide(ports.layer));
  });
});
