import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { login } from "./login.js";
import { selectLoginStrategy, type LoginStrategyEnvironment } from "./login-strategy.js";
import {
  authSelectedRegistry,
  deviceLoginRequest,
  makeAuthPorts,
} from "./test-support/test-helpers.js";

const interactive = { deviceCode: false, unattended: false };
const linux = { platform: "linux", isWSL: false } as const satisfies LoginStrategyEnvironment;

describe("Interactive sign-in flow selection", () => {
  it("chooses the device code on Linux with no display and no BROWSER", () => {
    expect(selectLoginStrategy(interactive, linux)).toBe("device-code");
  });

  it("chooses the browser on Linux with a display or a BROWSER command", () => {
    expect(selectLoginStrategy(interactive, { ...linux, DISPLAY: ":0" })).toBe("loopback");
    expect(selectLoginStrategy(interactive, { ...linux, WAYLAND_DISPLAY: "wayland-0" })).toBe(
      "loopback",
    );
    expect(selectLoginStrategy(interactive, { ...linux, BROWSER: "w3m" })).toBe("loopback");
  });

  it("chooses the browser under WSL, macOS, and Windows", () => {
    expect(selectLoginStrategy(interactive, { platform: "linux", isWSL: true })).toBe("loopback");
    expect(selectLoginStrategy(interactive, { platform: "darwin" })).toBe("loopback");
    expect(selectLoginStrategy(interactive, { platform: "win32" })).toBe("loopback");
  });

  it("chooses the device code over SSH without a display, even with BROWSER set", () => {
    expect(
      selectLoginStrategy(interactive, { platform: "darwin", SSH_CONNECTION: "1 2 3 4" }),
    ).toBe("device-code");
    expect(
      selectLoginStrategy(interactive, { ...linux, SSH_TTY: "/dev/pts/0", BROWSER: "w3m" }),
    ).toBe("device-code");
    expect(
      selectLoginStrategy(interactive, { ...linux, SSH_TTY: "/dev/pts/0", DISPLAY: ":0" }),
    ).toBe("loopback");
  });

  it("chooses the device code in CI and Codespaces", () => {
    expect(selectLoginStrategy(interactive, { platform: "darwin", CI: "1" })).toBe("device-code");
    expect(selectLoginStrategy(interactive, { platform: "darwin", CODESPACES: "true" })).toBe(
      "device-code",
    );
  });

  it.effect("says why it chose the device code", () => {
    const ports = makeAuthPorts({ environment: { SSH_TTY: "/dev/pts/0" } });
    return Effect.gen(function* () {
      yield* login(
        deviceLoginRequest({
          deviceCode: false,
          unattended: false,
          canAsk: false,
          machineOutput: false,
        }),
        authSelectedRegistry,
      );

      expect(ports.presenterState.deviceCodeFallbacks).toEqual(["remote-or-headless"]);
      expect(ports.deviceAuthorizations).toHaveLength(1);
      expect(ports.polledCodes).toHaveLength(1);
    }).pipe(Effect.provide(ports.layer));
  });
});
