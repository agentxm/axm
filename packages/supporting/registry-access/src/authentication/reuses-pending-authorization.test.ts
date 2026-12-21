import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { initiateDeviceLogin } from "./device-login.js";
import { PendingDeviceLoginStore } from "./pending-device-login-store.js";
import {
  authFailureCategory,
  makeAuthPorts,
  authEndpoint,
  otherAuthEndpoint,
} from "./test-support/test-helpers.js";

describe("Pending authorization reuse", () => {
  it.effect("reuses the pending sign-in and requires explicit replacement", () => {
    const ports = makeAuthPorts();
    const start = (restart = false) => initiateDeviceLogin(authEndpoint, { restart });

    return Effect.gen(function* () {
      yield* start();
      const store = yield* PendingDeviceLoginStore;
      const original = yield* store.load();

      // Every sign-in asks for the same thing, so a repeated request for the
      // same Registry is always the same request.
      const reused = yield* start();
      expect(yield* store.load()).toEqual(original);
      expect(ports.deviceAuthorizations).toHaveLength(1);
      expect(reused.flow).toBe("re-emitted");

      const changedRegistry = yield* initiateDeviceLogin(otherAuthEndpoint).pipe(Effect.flip);
      expect(authFailureCategory(changedRegistry)).toBe("conflict");
      expect(yield* store.load()).toEqual(original);

      yield* start(true);
      const replacement = yield* store.load();
      expect(Option.isSome(replacement)).toBe(true);
      expect(replacement).not.toEqual(original);
      expect(ports.deviceAuthorizations).toHaveLength(2);
    }).pipe(Effect.provide(ports.layer));
  });
});
