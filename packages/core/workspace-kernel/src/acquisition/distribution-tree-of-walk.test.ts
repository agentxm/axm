/**
 * A distribution-tree digest of a tree a strict integrity walk has just
 * walked replays that walk: its listings in their listing order, its link
 * targets, entry types, modes and file bytes. Its digest is that of a live
 * walk.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { computeMaterializedTreeIntegrityWalking } from "../workspace-state/index.js";
import { computeDistributionTreeIntegrity } from "./index.js";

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

/** The live digest, then the digest replaying a strict walk of the same root. */
const digests = (root: string) =>
  Effect.gen(function* () {
    const live = yield* Effect.result(computeDistributionTreeIntegrity(root));
    const walked = yield* computeMaterializedTreeIntegrityWalking(root);
    const walk = Option.getOrUndefined(walked.walk);
    if (walk === undefined) return yield* Effect.die("Expected a captured walk");
    const replayed = yield* Effect.result(
      computeDistributionTreeIntegrity(root, undefined, undefined, walk),
    );
    return { live, replayed };
  });

describe("distribution digest of a strict walk", () => {
  it.effect("digests a tree with a contained link as a live walk does", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* writeTree(root);
      const { live, replayed } = yield* digests(root);
      expect(live._tag).toBe("Success");
      expect(replayed).toEqual(live);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
