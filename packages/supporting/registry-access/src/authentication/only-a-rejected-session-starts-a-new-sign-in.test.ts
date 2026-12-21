import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { RegistryProblem, RegistryRequestFailed } from "@agentxm/registry-client";

import { login } from "./login.js";
import {
  authCredentialFile,
  authHandle,
  authRegistry,
  authRegistryHost,
  deviceLoginRequest,
  makeAuthPorts,
  authSelectedRegistry,
} from "./test-support/test-helpers.js";

const rejected = new RegistryProblem({
  category: "auth",
  title: "Unauthorized",
  metadata: {
    request: { service: "registry", url: `${authRegistry}/v1/auth/me` },
    response: { status: 401 },
  },
  cause: undefined,
});

const unreachable = new RegistryRequestFailed({
  category: "network",
  detail: "Could not read authenticated user: the Registry could not be reached.",
});

describe("Login over a stored session", () => {
  it.effect("reads the identity without naming the stored access token", () => {
    const named: Array<string | undefined> = [];
    const context = makeAuthPorts({
      credentials: authCredentialFile,
      auth: {
        getMe: (_endpoint, accessToken) =>
          Effect.sync(() => {
            named.push(accessToken);
            return {
              userHandle: authHandle,
              email: null,
              tokenType: "session",
              authority: "account" as const,
              permissions: null,
              resourceRestrictions: null,
              expiresAt: null,
              approvedAt: null,
              trustedPublisher: null,
            };
          }),
      },
    });
    return Effect.gen(function* () {
      expect(yield* login(deviceLoginRequest(), authSelectedRegistry)).toEqual({
        _tag: "SessionRetained",
        registryHost: authRegistryHost,
        handle: "@alice",
      });
      // Naming the token would carry it past the renewing transport, and a
      // session whose access token had lapsed would read as one the Registry
      // ended.
      expect(named).toEqual([undefined]);
    }).pipe(Effect.provide(context.layer));
  });

  it.effect("starts a new sign-in when the Registry rejects the session", () => {
    const context = makeAuthPorts({
      credentials: authCredentialFile,
      auth: { getMe: () => Effect.fail(rejected) },
    });
    return Effect.gen(function* () {
      yield* login(deviceLoginRequest(), authSelectedRegistry).pipe(Effect.exit);
      expect(context.deviceAuthorizations).toHaveLength(1);
    }).pipe(Effect.provide(context.layer));
  });

  it.effect("reports a Registry it could not ask, and starts no sign-in", () => {
    const context = makeAuthPorts({
      credentials: authCredentialFile,
      auth: { getMe: () => Effect.fail(unreachable) },
    });
    return Effect.gen(function* () {
      const failure = yield* login(deviceLoginRequest(), authSelectedRegistry).pipe(Effect.flip);
      expect(failure).toBe(unreachable);
      expect(context.deviceAuthorizations).toEqual([]);
      expect(context.presenterState.rejectedStoredCredentials).toEqual([]);
    }).pipe(Effect.provide(context.layer));
  });
});
