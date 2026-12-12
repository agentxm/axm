import { expect, layer } from "@effect/vitest";
import { expectTypeOf } from "vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  type AbsolutePath,
  type RelativePath,
  decodeAbsolutePathSync,
  decodeRelativePathSync,
  makeAbsolutePath,
  makeRelativePath,
  makeWorkspaceRelativePath,
  makeWorkspaceRelativeSourcePath,
  isPathSafe,
} from "./path-types.js";

layer(Path.layer, { excludeTestServices: true })("path-types", (it) => {
  it("rejects absolute paths at the relative schema boundary", () => {
    expectTypeOf<AbsolutePath>().not.toExtend<RelativePath>();
    expectTypeOf<RelativePath>().not.toExtend<AbsolutePath>();
    expect(() => decodeRelativePathSync("/tmp/file.md")).toThrow();
  });

  it("rejects escaping paths at the relative schema boundary", () => {
    expect(() => decodeRelativePathSync("../file.md")).toThrow();
  });

  it.effect("normalizes native paths before constructing branded values", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      expect(makeAbsolutePath(path, "/workspace/a/../b")).toBe("/workspace/b");
      expect(makeRelativePath(path, "a/../b")).toEqual(Option.some("b"));
      expect(makeRelativePath(path, "a/../../b")).toEqual(Option.none());
    }),
  );

  it.effect("reports foreign absolute prefixes as absent relative paths", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      for (const value of ["C:/outside/file.md", "\\\\server\\share\\file.md"]) {
        expect(makeRelativePath(path, value)).toEqual(Option.none());
        expect(makeWorkspaceRelativePath(path, "/workspace", value)).toEqual(Option.none());
      }
    }),
  );

  it.effect("rejects workspace-relative paths that escape root", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const result = makeWorkspaceRelativePath(
        path,
        decodeAbsolutePathSync("/workspace"),
        "/outside/file.md",
      );

      expect(Option.isNone(result)).toBe(true);
    }),
  );

  it.effect("represents selected local sources outside the workspace with parent segments", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const result = makeWorkspaceRelativeSourcePath(
        path,
        decodeAbsolutePathSync("/workspace"),
        "/outside/review",
      );

      expect(Option.getOrNull(result)).toBe(path.normalize("../outside/review"));
    }),
  );

  const pathSafe = (base: string, target: string) =>
    Effect.map(Path.Path, (path) => isPathSafe(path, base, target));

  it.effect("rejects a target that escapes via parent traversal", () =>
    Effect.map(pathSafe("/a/b", "/a/b/../../etc/passwd"), (safe) => expect(safe).toBe(false)),
  );

  it.effect("rejects a sibling whose name extends base (boundary check)", () =>
    Effect.map(pathSafe("/a/base", "/a/base-extended/file"), (safe) => expect(safe).toBe(false)),
  );
});
