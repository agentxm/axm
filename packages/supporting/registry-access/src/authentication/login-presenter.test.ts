import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import { CredentialStore } from "../credentials/credential-store.js";
import { initiateDeviceLogin, resumeDeviceLogin } from "./device-login.js";
import { PendingDeviceLoginStore } from "./pending-device-login-store.js";
import { makeAuthPorts, authEndpoint, authKey } from "./test-support/test-helpers.js";

describe("Authentication presentation failures", () => {
  it.effect("keeps an interrupted handoff interrupted and leaves authorization resumable", () => {
    const ports = makeAuthPorts({
      presenter: { awaitHuman: () => Effect.interrupt },
    });
    return Effect.gen(function* () {
      yield* initiateDeviceLogin(authEndpoint);
      const pending = yield* PendingDeviceLoginStore;
      const before = yield* pending.load();
      const exit = yield* resumeDeviceLogin(authEndpoint).pipe(Effect.exit);
      expect(Exit.hasInterrupts(exit)).toBe(true);
      expect(yield* pending.load()).toEqual(before);
      expect(Option.isNone(yield* (yield* CredentialStore).load(authKey))).toBe(true);
      expect(ports.polledCodes).toEqual([]);
    }).pipe(Effect.provide(ports.layer));
  });
});
