import { NetworkDisabled } from "@agentxm/host-primitives";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodePath from "@effect/platform-node/NodePath";
import * as Result from "effect/Result";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as HttpClient from "effect/http/HttpClient";
import { recordTrace } from "../test-support/test-helpers.js";
import { DeviceLoginInteractionTest } from "./device-login.js";
import { login, type LoginRequest } from "./login.js";
import {
  PendingDeviceLoginStore,
  PendingDeviceLoginStoreLive,
  type PendingDeviceLogin,
} from "./pending-device-login-store.js";
import {
  authClientOver,
  authKey,
  authSelectedRegistry,
  deviceLoginRequest,
  makeAuthPorts,
  otherAuthKey,
} from "./test-support/test-helpers.js";

it.effect("offline refuses login before credential reads, listeners or HTTP", () => {
  const ports = makeAuthPorts();
  const wire = HttpClient.make(() => Effect.die("Offline login must not dispatch"));
  return Effect.gen(function* () {
    const result = yield* Effect.result(
      login({ ...deviceLoginRequest(), deviceCode: false }, authSelectedRegistry),
    );
    expect(Result.isFailure(result)).toBe(true);
    if (Result.isFailure(result))
      expect(result.failure).toMatchObject({
        _tag: "RegistryRequestFailed",
        category: "network",
        reason: "network-required",
        detail: expect.stringContaining("network-required"),
      });
  }).pipe(
    Effect.provide(Layer.merge(ports.layer, authClientOver(wire))),
    Effect.provideService(NetworkDisabled, true),
  );
});

it.effect("keeps the device code out of the pending outcome, the presenter and the trace", () => {
  const trace = recordTrace();
  const ports = makeAuthPorts();
  /** A device code would only appear in one of these if the record leaked out. */
  const leaks = (value: unknown) => JSON.stringify(value).includes("fixture-device-secret");
  return Effect.gen(function* () {
    const outcome = yield* login(
      deviceLoginRequest({ deviceCode: false, machineOutput: false }),
      authSelectedRegistry,
    ).pipe(Effect.withTracer(trace.tracer), Effect.withTracerEnabled(true));
    expect(outcome._tag).toBe("PendingApproval");
    expect(ports.deviceAuthorizations).toEqual(["fixture-device-secret-1"]);
    expect(ports.presenterState.pendingApprovals).toHaveLength(1);
    expect(leaks(outcome)).toBe(false);
    expect(leaks(ports.presenterState)).toBe(false);
    expect(trace.spans.length).toBeGreaterThan(0);
    const attributes = trace.spans.map((span) => [span.name, Object.fromEntries(span.attributes)]);
    expect(leaks(attributes)).toBe(false);
  }).pipe(Effect.provide(ports.layer));
});

/**
 * The live pending-sign-in store in a temporary AXM home, with a second store
 * on the same file standing for another invocation.
 */
const sharedPendingStore = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = yield* fs.makeTempDirectoryScoped({ prefix: "axm-pending-login-" });
  const config = ConfigProvider.layer(ConfigProvider.fromEnvRecord({ AXM_USER_HOME: home }));
  const layer = PendingDeviceLoginStoreLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(FileSystem.FileSystem, fs),
        Layer.succeed(Path.Path, path),
        config,
      ),
    ),
  );
  const foreign = Context.get(yield* Layer.build(layer), PendingDeviceLoginStore);
  const writeForeign = (record: PendingDeviceLogin) => foreign.save(record).pipe(Effect.orDie);
  return { layer, writeForeign };
}).pipe(Effect.provide(Layer.merge(NodeFileSystem.layer, NodePath.layer)));

const pendingRecord = (overrides: Partial<PendingDeviceLogin> = {}): PendingDeviceLogin => ({
  version: 3,
  registryUrl: authKey,
  deviceCode: "fixture-device-secret-pending",
  userCode: "WXYZ-9876",
  verificationUri: "https://identity.example.test/device",
  verificationUriComplete: "https://identity.example.test/device?user_code=WXYZ-9876",
  interval: 1,
  expiresAt: DateTime.makeUnsafe("2099-01-01T00:00:00.000Z"),
  ...overrides,
});

/** An attended sign-in that names no flow. */
const attendedLogin = (overrides: Partial<LoginRequest> = {}) =>
  deviceLoginRequest({
    deviceCode: false,
    unattended: false,
    canAsk: true,
    machineOutput: false,
    ...overrides,
  });

describe("a sign-in that hands off to a browser", () => {
  it.effect("waits on a record another invocation put in place while the browser opened", () => {
    const storeRef: { write?: (record: PendingDeviceLogin) => Effect.Effect<void> } = {};
    const browser = DeviceLoginInteractionTest({
      openBrowser: () =>
        (storeRef.write?.(pendingRecord({ registryUrl: otherAuthKey })) ?? Effect.void).pipe(
          Effect.as(true),
        ),
    });
    return Effect.scoped(
      Effect.gen(function* () {
        const store = yield* sharedPendingStore;
        storeRef.write = store.writeForeign;
        const ports = makeAuthPorts();
        const failure = yield* Effect.flip(
          login(attendedLogin({ waitForHumanSeconds: 300 }), authSelectedRegistry).pipe(
            Effect.provide(Layer.mergeAll(ports.layer, browser.layer, store.layer)),
          ),
        );
        expect(failure).toMatchObject({ category: "conflict" });
        expect(ports.deviceAuthorizations).toEqual(["fixture-device-secret-1"]);
        expect(ports.polledCodes).toEqual([]);
      }),
    );
  });
});
