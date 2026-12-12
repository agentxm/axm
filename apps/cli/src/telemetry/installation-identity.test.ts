import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { loadOrCreateInstallationId } from "./installation-identity.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

const identityStorage = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = yield* fs.makeTempDirectoryScoped();
  return {
    fs,
    storage: ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
    directory: path.join(home, ".axm", "telemetry"),
    file: path.join(home, ".axm", "telemetry", "installation-id"),
  };
});

/**
 * Storage whose writes stall after creating their file and before writing to
 * it, as a native write does when it is aborted while its open is in flight.
 */
const stallingWrites = (started: Deferred.Deferred<void>) =>
  Layer.effect(
    FileSystem.FileSystem,
    Effect.map(FileSystem.FileSystem, (fs) =>
      FileSystem.FileSystem.of({
        ...fs,
        writeFileString: (path, _data, options) =>
          fs
            .writeFileString(path, "", options)
            .pipe(
              Effect.andThen(Deferred.succeed(started, undefined)),
              Effect.andThen(Effect.never),
            ),
      }),
    ),
  );

describe("installation identity", () => {
  it.effect("an interrupted first creation leaves no identity behind for the next load", () =>
    Effect.gen(function* () {
      const { fs, storage, directory } = yield* identityStorage;
      const started = yield* Deferred.make<void>();
      const creating = yield* loadOrCreateInstallationId.pipe(
        Effect.provide(Layer.merge(stallingWrites(started), storage)),
        Effect.forkChild,
      );
      yield* Deferred.await(started);
      yield* Fiber.interrupt(creating);
      expect(yield* fs.readDirectory(directory)).toEqual([]);

      const identity = yield* loadOrCreateInstallationId.pipe(Effect.provide(storage));
      expect(identity).toMatch(UUID_PATTERN);
      expect(yield* fs.readDirectory(directory)).toEqual(["installation-id"]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("concurrent creators share the published identity and remove all staging files", () =>
    Effect.gen(function* () {
      const { fs, storage, directory, file } = yield* identityStorage;
      const identities = yield* Effect.all(
        [loadOrCreateInstallationId, loadOrCreateInstallationId],
        {
          concurrency: 2,
        },
      ).pipe(Effect.provide(storage));
      const published = (yield* fs.readFileString(file)).trim();
      expect(published).toMatch(UUID_PATTERN);
      expect(identities).toEqual([published, published]);
      expect(yield* fs.readDirectory(directory)).toEqual(["installation-id"]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("corrupt storage fails without attempting to stage a replacement", () =>
    Effect.gen(function* () {
      const { fs, storage, directory, file } = yield* identityStorage;
      yield* fs.makeDirectory(directory, { recursive: true });
      yield* fs.writeFileString(file, "corrupt");
      const readOnly = FileSystem.FileSystem.of({
        ...fs,
        makeDirectory: () => Effect.die("unexpected identity creation"),
      });
      const error = yield* loadOrCreateInstallationId.pipe(
        Effect.provide(Layer.merge(storage, Layer.succeed(FileSystem.FileSystem, readOnly))),
        Effect.flip,
      );
      expect(error._tag).toBe("NoSuchElementError");
      expect(yield* fs.readFileString(file)).toBe("corrupt");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
