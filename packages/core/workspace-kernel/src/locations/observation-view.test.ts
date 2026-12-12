// @effect-diagnostics unstableApiUsage:off — PathFilter preserves hidden-file behavior with the pinned Effect filesystem API.
import { resolveNativeReferent } from "./native-address.js";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PathFilter from "effect/PathFilter";
import * as Path from "effect/Path";
import { observationViewLayer } from "./observation-view.js";

describe("captured filesystem view", () => {
  it.effect("maps absolute links to staged bytes and refuses external links before reading", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const live = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const staged = yield* fs
        .makeTempDirectoryScoped()
        .pipe(Effect.flatMap(resolveNativeReferent));
      const external = yield* fs
        .makeTempDirectoryScoped()
        .pipe(Effect.flatMap(resolveNativeReferent));
      yield* fs.writeFileString(path.join(live, "config"), "live-only");
      yield* fs.writeFileString(path.join(staged, "config"), "staged-only");
      yield* fs.writeFileString(path.join(external, "config"), "external-only");
      yield* fs.symlink(path.join(live, "config"), path.join(staged, "alias"));
      yield* fs.symlink(path.join(external, "config"), path.join(staged, "escape"));
      yield* fs.symlink("loop", path.join(staged, "loop"));
      yield* fs.makeDirectory(path.join(staged, "nested"));
      yield* fs.writeFileString(path.join(staged, "nested", "staged.txt"), "staged");
      yield* fs.makeDirectory(path.join(live, "nested"));
      yield* fs.writeFileString(path.join(live, "nested", "live.txt"), "live");
      yield* fs.symlink(path.join(live, "nested"), path.join(staged, "directory-alias"));
      yield* fs.symlink(external, path.join(staged, "directory-escape"));
      const view = yield* FileSystem.FileSystem.pipe(
        Effect.provide(
          observationViewLayer({
            kind: "git-index",
            readRoot: staged,
            displayRoot: live,
            fingerprint: "captured-index",
          }),
        ),
      );
      expect(yield* view.readDirectoryEntries(path.join(staged, "directory-alias"))).toEqual([
        { name: "staged.txt", type: "File" },
      ]);
      expect((yield* view.lstat(path.join(staged, "directory-alias"))).type).toBe("SymbolicLink");
      const contents = yield* view.readDirectory(staged, { recursive: true });
      expect(contents).toContain(path.join("nested", "staged.txt"));
      expect(contents).not.toContain(path.join("directory-alias", "staged.txt"));
      expect(contents).not.toContain(path.join("directory-escape", "config"));
      for (const directory of [live, path.join(staged, "directory-escape")]) {
        const result = yield* view.readDirectoryEntries(directory).pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        if (result._tag === "Failure") expect(result.failure.reason._tag).toBe("PermissionDenied");
      }
      yield* fs.writeFileString(path.join(staged, "nested", ".hidden.txt"), "hidden");
      expect(yield* view.glob("**/*.txt", { root: staged })).toEqual(["nested/staged.txt"]);
      expect(
        yield* view.glob(PathFilter.select("**/*.txt", { dot: true }), { root: staged }),
      ).toEqual(["nested/.hidden.txt", "nested/staged.txt"]);
      expect(yield* view.glob(["**/*.txt", "!nested"], { root: staged })).toEqual([]);
      expect(yield* view.glob("directory-alias/*.txt", { root: staged })).toEqual([
        "directory-alias/staged.txt",
      ]);
      const escapedGlob = yield* view
        .glob("directory-escape/*.txt", { root: staged })
        .pipe(Effect.result);
      expect(escapedGlob._tag).toBe("Failure");
      if (escapedGlob._tag === "Failure")
        expect(escapedGlob.failure.reason._tag).toBe("PermissionDenied");
      expect(yield* view.readFileString(path.join(staged, "alias"))).toBe("staged-only");
      expect(yield* view.readLink(path.join(staged, "alias"))).toBe(path.join(live, "config"));
      expect(yield* view.realPath(path.join(staged, "alias"))).toBe(path.join(staged, "config"));
      for (const file of [
        path.join(staged, "escape"),
        path.join(staged, "loop"),
        path.join(live, "config"),
      ]) {
        const result = yield* view.readFile(file).pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        if (result._tag === "Failure") expect(result.failure.reason._tag).toBe("PermissionDenied");
      }
      expect(
        (yield* view.writeFileString(path.join(staged, "config"), "write").pipe(Effect.result))
          ._tag,
      ).toBe("Failure");
      expect(yield* fs.readFileString(path.join(staged, "config"))).toBe("staged-only");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
