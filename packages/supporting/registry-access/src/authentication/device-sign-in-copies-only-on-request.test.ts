import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { login } from "./login.js";
import {
  deviceLoginRequest,
  makeAuthPorts,
  authSelectedRegistry,
} from "./test-support/test-helpers.js";

const interactiveRequest = (overrides: Parameters<typeof deviceLoginRequest>[0] = {}) =>
  deviceLoginRequest({ unattended: false, canAsk: true, machineOutput: false, ...overrides });

describe("Device sign-in and the clipboard", () => {
  it.effect("a waited sign-in presents the code without copying it", () => {
    const ports = makeAuthPorts();
    return Effect.gen(function* () {
      yield* login(interactiveRequest(), authSelectedRegistry);

      expect(ports.presenterState.handoffs).toHaveLength(1);
      expect(ports.deviceInteractionState.copyToClipboardCalls).toEqual([]);
    }).pipe(Effect.provide(ports.layer));
  });

  it.effect("a sign-in nothing waits on copies nothing", () => {
    const ports = makeAuthPorts();
    return Effect.gen(function* () {
      yield* login(interactiveRequest({ unattended: true, canAsk: false }), authSelectedRegistry);

      expect(ports.presenterState.pendingApprovals).toHaveLength(1);
      expect(ports.deviceInteractionState.copyToClipboardCalls).toEqual([]);
    }).pipe(Effect.provide(ports.layer));
  });
});
