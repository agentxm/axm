import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { computeDistributionTreeIntegrity, resolveFileSelection } from "../../acquisition/index.js";
import { observeGitIgnoreInputs } from "../index.js";

const writeTree = Effect.fn(function* (root: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  for (const directory of ["src/deep", "empty", ".git", "drafts"])
    yield* fs.makeDirectory(path.join(root, directory), { recursive: true });
  yield* fs.writeFileString(path.join(root, "skill.json"), "{}");
  yield* fs.writeFileString(path.join(root, "src", "SKILL.md"), "# Review\n");
  yield* fs.writeFileString(path.join(root, "src", "deep", "run.sh"), "#!/bin/sh\n");
  yield* fs.chmod(path.join(root, "src", "deep", "run.sh"), 0o755);
  yield* fs.writeFileString(path.join(root, ".git", "config"), "administration");
  yield* fs.writeFileString(path.join(root, "drafts", "note.md"), "unpublished");
  yield* fs.symlink("SKILL.md", path.join(root, "src", "guide.md"));
});

describe("distribution selection from Git ignore policy", () => {
  it.effect("a standalone digest sees a directory introduced after ignore discovery", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* writeTree(root);
      const snapshot = yield* observeGitIgnoreInputs({ packageRoot: root, boundaryRoot: root });
      const selection = resolveFileSelection({
        packageDirectory: snapshot.packageDirectory,
        gitignore: snapshot.rules,
        manifest: "skill.json",
      });
      const original = yield* computeDistributionTreeIntegrity(root, selection);
      const newDirectory = path.join(root, "added");
      yield* fs.makeDirectory(newDirectory);
      yield* fs.writeFileString(path.join(newDirectory, "new.md"), "new file");
      const latest = yield* computeDistributionTreeIntegrity(root, selection);
      expect(latest).not.toBe(original);
      expect(latest).toBe(yield* computeDistributionTreeIntegrity(root));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a retained link to a directory excluded by the selected ignore policy", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* writeTree(root);
      yield* fs.writeFileString(path.join(root, ".gitignore"), "drafts/\n");
      const snapshot = yield* observeGitIgnoreInputs({ packageRoot: root, boundaryRoot: root });
      const selection = resolveFileSelection({
        packageDirectory: snapshot.packageDirectory,
        gitignore: snapshot.rules,
        manifest: "skill.json",
      });
      yield* fs.symlink("../drafts/note.md", path.join(root, "src", "draft.md"));
      yield* fs.symlink("drafts", path.join(root, "notes"));
      expect(
        (yield* computeDistributionTreeIntegrity(root, selection).pipe(Effect.result))._tag,
      ).toBe("Failure");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
