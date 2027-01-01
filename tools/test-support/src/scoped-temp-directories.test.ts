import * as path from "node:path";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { layerScopedTempDirectories } from "./scoped-temp-directories.js";

it.effect("a backup outlives the operation scope and is removed when the test layer fails", () =>
  Effect.gen(function* () {
    const host = yield* FileSystem.FileSystem;
    const root = yield* host.makeTempDirectoryScoped();
    const failure = yield* Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* Effect.scoped(
        fs.makeTempDirectory({ directory: root, prefix: "backup-" }),
      );
      const file = path.join(directory, "original");
      yield* fs.writeFileString(file, "before");
      expect(yield* host.readFileString(file)).toBe("before");
      return yield* Effect.fail({ _tag: "WriteFailed" as const, directory });
    }).pipe(Effect.provide(layerScopedTempDirectories), Effect.flip);
    if (failure._tag !== "WriteFailed") return yield* failure;
    expect(path.dirname(failure.directory)).toBe(root);
    expect(path.basename(failure.directory)).toMatch(/^backup-/u);
    expect(yield* host.exists(failure.directory)).toBe(false);
    expect(yield* host.readDirectory(root)).toEqual([]);
  }).pipe(Effect.provide(NodeFileSystem.layer)),
);
