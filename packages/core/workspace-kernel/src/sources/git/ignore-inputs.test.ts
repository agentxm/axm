import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { observeGitIgnoreInputs } from "../index.js";

describe("publication ignore discovery", () => {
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
