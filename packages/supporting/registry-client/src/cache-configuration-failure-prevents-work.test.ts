import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as HttpClient from "effect/http/HttpClient";

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import { makeUserArchiveCache } from "./archive-cache.js";
import { resolveAxmCacheRoot } from "@agentxm/host-primitives";
import { makeRegistryClientFactory } from "./registry-client-factory.js";
import { passThroughRegistryAuthorization } from "./testing.js";

describe("Cache placement configuration", () => {
  for (const key of ["AXM_USER_HOME", "LOCALAPPDATA", "XDG_CACHE_HOME"]) {
    it.effect(`preserves an unavailable ${key} source before any cache or network work`, () =>
      Effect.gen(function* () {
        const sourceError = new ConfigProvider.SourceError({ message: "source unavailable" });
        const provider = ConfigProvider.make((path) =>
          path[0] === key ? Effect.fail(sourceError) : Effect.succeed(undefined),
        );
        const writes: string[] = [];
        let requests = 0;
        const fs = FileSystem.makeNoop({
          makeDirectory: (path) =>
            Effect.sync(() => {
              writes.push(path);
            }),
          writeFile: (path) =>
            Effect.sync(() => {
              writes.push(path);
            }),
          rename: (path) =>
            Effect.sync(() => {
              writes.push(path);
            }),
          remove: (path) =>
            Effect.sync(() => {
              writes.push(path);
            }),
        });
        const http = HttpClient.make(() =>
          Effect.sync(() => {
            requests += 1;
          }).pipe(Effect.andThen(Effect.die("Unexpected request"))),
        );
        const path = yield* Path.Path;
        const factory = makeRegistryClientFactory({
          httpClient: http,
          fileSystem: fs,
          path,
          authorization: passThroughRegistryAuthorization,
        });
        const effects = [
          resolveAxmCacheRoot().pipe(Effect.asVoid),
          makeUserArchiveCache().pipe(
            Effect.flatMap((cache) => cache.prune()),
            Effect.asVoid,
          ),
          factory.pipe(
            Effect.flatMap((value) =>
              value.forEndpoint(decodeRegistryEndpointSync("https://registry.example.test")),
            ),
            Effect.asVoid,
          ),
        ];
        for (const effect of effects) {
          const failure = yield* effect.pipe(
            Effect.provide(
              Layer.mergeAll(
                Layer.succeed(FileSystem.FileSystem, fs),
                ConfigProvider.layer(provider),
              ),
            ),
            Effect.flip,
          );
          expect(failure).toMatchObject({ _tag: "ConfigError", cause: sourceError });
        }
        expect(writes).toEqual([]);
        expect(requests).toBe(0);
      }).pipe(Effect.provide(Path.layer)),
    );
  }
});
