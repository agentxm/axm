import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { sha512Integrity } from "@agentxm/host-primitives";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import {
  makeFileRegistry,
  OfflineHttpClient,
  RegistryClientFactoryTest,
} from "@agentxm/registry-client/testing";
import {
  MAX_OPERATION_BUFFERED_ARCHIVE_BYTES,
  OperationBufferedArchiveBudget,
  makeOperationBufferedArchiveBudget,
} from "@agentxm/registry-client";
import { materializeRegistryPackageWithTreeIntegrity } from "./index.js";

const platform = Layer.provideMerge(
  RegistryClientFactoryTest(OfflineHttpClient),
  NodeServices.layer,
);

describe("Registry package buffered-archive reservation", () => {
  it.effect("holds one buffered-archive reservation for a fetched archive through staging", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const registry = yield* Effect.acquireRelease(
        Effect.sync(() => makeFileRegistry()),
        (registry) => Effect.sync(() => registry.cleanup()),
      );
      registry.writeSkill("review", [{ version: "1.0.0", body: "Review" }]);
      const archivePath = registry.storedFiles().find((file) => file.endsWith("1.0.0.zip"));
      if (archivePath === undefined) return yield* Effect.die(new Error("Fixture archive missing"));
      const integrity = sha512Integrity(yield* fs.readFile(path.join(registry.root, archivePath)));
      const baseDir = yield* fs.makeTempDirectoryScoped({ prefix: "axm-registry-fetched-" });
      const destinationPath = path.join(baseDir, "package");
      const budget = yield* makeOperationBufferedArchiveBudget(
        MAX_OPERATION_BUFFERED_ARCHIVE_BYTES,
      );
      // Mark the span in which the reservation is held around the real budget.
      let held = false;
      const heldWhileStaged: Array<boolean> = [];
      const tracked = OperationBufferedArchiveBudget.of({
        capacityBytes: budget.capacityBytes,
        withBufferedArchive: (effect) =>
          budget.withBufferedArchive(
            Effect.acquireUseRelease(
              Effect.sync(() => {
                held = true;
              }),
              () => effect,
              () =>
                Effect.sync(() => {
                  held = false;
                }),
            ),
          ),
      });

      yield* materializeRegistryPackageWithTreeIntegrity({
        baseDir,
        destinationPath,
        transient: true,
        validate: (stagingPath) =>
          fs.exists(path.join(stagingPath, "skill.json")).pipe(
            Effect.flatMap((staged) =>
              staged
                ? Effect.sync(() => {
                    heldWhileStaged.push(held);
                  })
                : Effect.die(new Error("Extracted archive missing from staging")),
            ),
            Effect.orDie,
          ),
        sourceLocation: decodeRegistryEndpointSync(registry.url),
        owner: decodeHandleSync("@acme"),
        type: "skill",
        name: decodeExtensionNameSync("review"),
        version: decodeVersionSync("1.0.0"),
        integrity: Option.some(integrity),
        publisherBindingId: "hbnd_test",
        messages: { integrityMismatchDetail: "Fixture integrity" },
      }).pipe(Effect.provideService(OperationBufferedArchiveBudget, tracked));

      // Extraction and validation of the staged tree run under the reservation.
      expect(heldWhileStaged).toEqual([true]);
      expect(held).toBe(false);
      expect(yield* fs.exists(path.join(destinationPath, "skill.json"))).toBe(true);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});
