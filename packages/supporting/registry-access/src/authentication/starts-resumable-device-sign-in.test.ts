import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { CredentialStore } from "../credentials/credential-store.js";
import { DeviceLoginPendingResultSchema } from "./device-login.js";
import { login } from "./login.js";
import { PendingDeviceLoginStore } from "./pending-device-login-store.js";
import {
  authRegistry,
  deviceLoginRequest,
  resumeLoginRequest,
  makeAuthPorts,
  authSelectedRegistry,
  authKey,
} from "./test-support/test-helpers.js";

describe("Unattended device sign-in", () => {
  for (const wait of [false, true]) {
    it.effect(
      `a Registry mismatch offers the original Registry recovery (wait=${String(wait)})`,
      () => {
        const ports = makeAuthPorts();
        return Effect.gen(function* () {
          yield* login(deviceLoginRequest(), authSelectedRegistry);
          const before = yield* (yield* PendingDeviceLoginStore).load();
          const failure = yield* Effect.flip(
            login(wait ? resumeLoginRequest() : deviceLoginRequest(), {
              ...authSelectedRegistry,
              endpoint: decodeHttpRegistryEndpointSync("https://other-registry.example.test"),
              host: "other-registry.example.test",
            }),
          );
          expect(failure._tag).toBe("RegistryAccessFailed");
          if (failure._tag !== "RegistryAccessFailed") return;
          expect(failure.suggestions).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                cmd: `axm login --registry ${authRegistry} --device-code --wait-for-human 300 --json`,
              }),
            ]),
          );
          expect(yield* (yield* PendingDeviceLoginStore).load()).toEqual(before);
          expect(ports.polledCodes).toEqual([]);
        }).pipe(Effect.provide(ports.layer));
      },
    );
  }

  it.effect("returns the action without credentials or polling", () => {
    const ports = makeAuthPorts();
    return Effect.gen(function* () {
      const outcome = yield* login(deviceLoginRequest(), authSelectedRegistry);

      const pending = yield* (yield* PendingDeviceLoginStore).load();
      expect(Option.isSome(pending)).toBe(true);
      expect(Option.isNone(yield* (yield* CredentialStore).load(authKey))).toBe(true);
      expect(ports.polledCodes).toEqual([]);
      expect(ports.deviceInteractionState.openBrowserCalls).toEqual([]);
      expect(ports.deviceInteractionState.copyToClipboardCalls).toEqual([]);
      // Machine output consumed the document, so nothing was presented to a person.
      expect(ports.presenterState.handoffs).toEqual([]);
      expect(ports.presenterState.pendingApprovals).toEqual([]);

      expect(outcome._tag).toBe("PendingApproval");
      if (outcome._tag !== "PendingApproval") return;
      const emitted = outcome.result;
      expect(Schema.encodeUnknownSync(DeviceLoginPendingResultSchema)(emitted)).toMatchObject({
        status: "pending-human",
        blockedOn: "human",
        retryable: true,
        verificationUri: "https://identity.example.test/device",
        verificationUriComplete: "https://identity.example.test/device?user_code=ABCD-1234",
        userCode: "ABCD-1234",
        expiresAt: "1970-01-01T00:15:00.000Z",
        resume: `axm login --registry ${authRegistry} --device-code --wait-for-human 300 --json`,
      });
      expect(JSON.stringify(outcome)).not.toContain("fixture-device-secret");
    }).pipe(Effect.provide(ports.layer));
  });
});
