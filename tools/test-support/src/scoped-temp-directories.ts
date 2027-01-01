import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Scope from "effect/Scope";

/** Keep deliberately retained recovery files available until the test layer closes. */
export const layerScopedTempDirectories = Layer.effect(
  FileSystem.FileSystem,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const scope = yield* Effect.scope;
    return {
      ...fs,
      makeTempDirectory: (options) =>
        fs.makeTempDirectoryScoped(options).pipe(Scope.provide(scope)),
    } satisfies FileSystem.FileSystem;
  }),
);
