import { createHash, Hash } from "node:crypto";
import { vi } from "vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { observeGitIgnoreInputs } from "../index.js";

describe("publication ignore discovery", () => {
  it.effect(
    "fresh package walks reuse the empty root fingerprint and discover a newly added ignore file",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const packageRoot = yield* fs.makeTempDirectoryScoped();
        const inputs = { packageRoot, boundaryRoot: packageRoot };
        const empty = JSON.stringify({ packageDirectory: "", observed: [] });
        const expected = createHash("sha256").update(empty).digest("hex");
        const walks: string[] = [];
        const counted = FileSystem.make({
          ...fs,
          readDirectory: (directory) =>
            Effect.suspend(() => {
              walks.push(directory);
              return fs.readDirectory(directory);
            }),
        });
        const hashes = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const observe = observeGitIgnoreInputs(inputs).pipe(
          Effect.provideService(FileSystem.FileSystem, counted),
        );
        expect((yield* observe).fingerprint).toBe(expected);
        const firstHashes = hashes.mock.calls.filter(([input]) => input === empty).length;
        expect((yield* observe).fingerprint).toBe(expected);
        expect(hashes.mock.calls.filter(([input]) => input === empty)).toHaveLength(firstHashes);
        yield* fs.writeFileString(path.join(packageRoot, ".gitignore"), "*.tmp");
        const current = yield* observe;
        expect(current.fingerprint).not.toBe(expected);
        expect(current.rules.map((rule) => rule.pattern)).toEqual(["*.tmp"]);
        expect(walks).toEqual([packageRoot, packageRoot, packageRoot]);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect("bounds standalone directories and refuses linked ignore files", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const packageRoot = path.join(root, "package");
      yield* fs.makeDirectory(packageRoot);
      yield* fs.writeFileString(path.join(root, ".gitignore"), "**\n");
      const snapshot = yield* observeGitIgnoreInputs({ packageRoot });
      expect(snapshot.boundaryRoot).toBe(packageRoot);
      expect(snapshot.rules).toEqual([]);
      yield* fs.symlink(path.join(root, ".gitignore"), path.join(packageRoot, ".gitignore"));
      const result = yield* observeGitIgnoreInputs({ packageRoot }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
