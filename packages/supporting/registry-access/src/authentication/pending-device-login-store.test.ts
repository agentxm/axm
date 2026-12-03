import { describe, expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as ConfigProvider from "effect/ConfigProvider";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";

import {
  PendingDeviceLoginStore,
  PendingDeviceLoginStoreLive,
  type PendingDeviceLogin,
} from "./pending-device-login-store.js";

const pending: PendingDeviceLogin = {
  version: 3,
  registryUrl: "https://registry.agentxm.ai",
  deviceCode: "device-secret",
  userCode: "ABCD-1234",
  verificationUri: "https://agentxm.ai/device",
  verificationUriComplete: "https://agentxm.ai/device?user_code=ABCD-1234",
  interval: 5,
  expiresAt: DateTime.makeUnsafe("2099-08-03T15:10:00Z"),
};

/**
 * The live store over the real filesystem. AXM configuration comes from the
 * provided environment; `HOME` stays a process variable because node:os reads
 * the platform home from it.
 */
const liveStore = (environment: Record<string, string>) =>
  PendingDeviceLoginStoreLive.pipe(
    Layer.provide(
      Layer.merge(
        NodeServices.layer,
        ConfigProvider.layer(ConfigProvider.fromEnv({ env: environment })),
      ),
    ),
  );

const testHome = "/pending-login-home";
const testFile = `${testHome}/.axm/pending-login.json`;

/** Filesystem substitutions exercise failure semantics, not native mode enforcement. */
const injectedStore = (fileSystem: FileSystem.FileSystem) =>
  PendingDeviceLoginStoreLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(FileSystem.FileSystem, fileSystem),
        Path.layer,
        ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: testHome } })),
      ),
    ),
  );

describe("PendingDeviceLoginStore", () => {
  it.effect("writes the directory and bearer-equivalent device code with restrictive modes", () => {
    const home = mkdtempSync(join(tmpdir(), "axm-pending-login-"));
    const previousHome = process.env["HOME"];
    process.env["HOME"] = home;
    const layer = liveStore({});

    return Effect.gen(function* () {
      const store = yield* PendingDeviceLoginStore;
      yield* store.save(pending);
      expect(statSync(join(home, ".axm")).mode & 0o777).toBe(0o700);
      expect(statSync(join(home, ".axm", "pending-login.json")).mode & 0o777).toBe(0o600);
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          if (previousHome === undefined) delete process.env["HOME"];
          else process.env["HOME"] = previousHome;
          rmSync(home, { recursive: true, force: true });
        }),
      ),
      Effect.provide(layer),
    );
  });

  it.effect("removes invalid pending state without disclosing its device code", () => {
    const deviceCode = "private-device-code-must-not-appear-in-errors";
    const invalid = JSON.stringify({ ...pending, version: 1, deviceCode });

    return Effect.gen(function* () {
      const removed = yield* Ref.make<ReadonlyArray<string>>([]);
      const fileSystem = FileSystem.makeNoop({
        readFileString: () => Effect.succeed(invalid),
        remove: (path) => Ref.update(removed, (previous) => [...previous, path]),
      });
      const error = yield* Effect.gen(function* () {
        const store = yield* PendingDeviceLoginStore;
        return yield* Effect.flip(store.load());
      }).pipe(Effect.provide(injectedStore(fileSystem)));

      expect(yield* Ref.get(removed)).toEqual([testFile]);
      expect(error.detail).toContain("has been removed");
      expect(JSON.stringify(error)).not.toContain(deviceCode);
      expect(String(error)).not.toContain(deviceCode);
    });
  });
});
