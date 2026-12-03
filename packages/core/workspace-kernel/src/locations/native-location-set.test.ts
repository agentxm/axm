import { resolveNativeReferent } from "./native-address.js";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { CanonicalNativePathLive } from "./live.js";
import { captureNativeLocationSet } from "./native-location-set.js";
import { observationViewLayer } from "./observation-view.js";

// The live canonical-spelling port exists only on these hosts.
const hostCanonicalPath = process.platform === "linux" || process.platform === "darwin";

describe("finite native location observations", () => {
  it.effect("a new phase detects retargeted aliases and absent entries becoming present", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const first = path.join(root, "first");
      const second = path.join(root, "second");
      const alias = path.join(root, "alias");
      const target = path.join(alias, "config.json");
      const previouslyAbsent = path.join(first, "later.json");
      yield* fs.makeDirectory(first);
      yield* fs.makeDirectory(second);
      yield* fs.symlink(first, alias);
      const capture = captureNativeLocationSet({
        entries: [target, alias, previouslyAbsent],
        referents: [alias],
      });
      const before = yield* capture;
      yield* fs.remove(alias);
      yield* fs.symlink(second, alias);
      yield* fs.writeFileString(path.join(second, "config.json"), "{}");
      yield* fs.writeFileString(previouslyAbsent, "{}");
      const after = yield* capture;
      expect((yield* before.entry(target)).kind).toBe("absent");
      expect((yield* before.entry(target)).entryPath).toBe(path.join(first, "config.json"));
      expect((yield* after.entry(target)).kind).toBe("file");
      expect((yield* after.entry(target)).entryPath).toBe(path.join(second, "config.json"));
      expect((yield* before.entry(alias)).linkTarget).toBe(first);
      expect((yield* after.entry(alias)).linkTarget).toBe(second);
      expect((yield* before.entry(previouslyAbsent)).kind).toBe("absent");
      expect((yield* after.entry(previouslyAbsent)).kind).toBe("file");
      expect(yield* before.referent(alias)).toBe(first);
      expect(yield* after.referent(alias)).toBe(second);
      expect((yield* after.entry(path.join(root, "uncaptured")).pipe(Effect.result))._tag).toBe(
        "Failure",
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("captures remain bound to their selected filesystem view", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const live = path.join(root, "live");
      const staged = path.join(root, "staged");
      yield* fs.makeDirectory(live);
      yield* fs.makeDirectory(staged);
      yield* fs.writeFileString(path.join(live, "config.json"), "{}");
      const liveTarget = path.join(live, "config.json");
      const stagedTarget = path.join(staged, "config.json");
      const working = yield* captureNativeLocationSet({ entries: [liveTarget] });
      const index = yield* captureNativeLocationSet({ entries: [stagedTarget, liveTarget] }).pipe(
        Effect.provide(
          observationViewLayer({
            kind: "git-index",
            readRoot: staged,
            displayRoot: live,
            fingerprint: "captured-index",
          }),
        ),
      );
      expect((yield* working.entry(liveTarget)).kind).toBe("file");
      expect((yield* index.entry(stagedTarget)).kind).toBe("absent");
      expect((yield* index.entry(liveTarget).pipe(Effect.result))._tag).toBe("Failure");
      expect((yield* working.entry(liveTarget)).kind).toBe("file");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.skipIf(!hostCanonicalPath)(
    "a new capture observes a directory recreated under the same canonical spelling",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const directory = path.join(root, "directory");
        const target = path.join(directory, "config.json");
        yield* fs.makeDirectory(directory);
        const capture = captureNativeLocationSet({ entries: [directory, target] }).pipe(
          Effect.provide(CanonicalNativePathLive),
        );
        const before = yield* capture;
        yield* fs.rename(directory, path.join(root, "previous"));
        yield* fs.makeDirectory(directory);
        const after = yield* capture;
        const previous = yield* before.entry(directory);
        const current = yield* after.entry(directory);
        expect(current.entryPath).toBe(directory);
        expect(current.kind).toBe("directory");
        expect(current.inode).toBeDefined();
        expect(current.inode).not.toBe(previous.inode);
        expect((yield* after.entry(target)).entryPath).toBe(target);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
