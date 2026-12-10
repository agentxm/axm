import { NativePlatformTest } from "./testing.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import {
  captureCopiedDirectory,
  copiedDirectoryCanReplaceWith,
  copiedDirectoryIsCurrent,
  copiedDirectoryIsCurrentWith,
} from "./copied-directory.js";
import { CanonicalNativePathLive } from "./live.js";
import { resolveNativeReferent } from "./native-address.js";

const platform = Layer.provideMerge(CanonicalNativePathLive, NativePlatformTest);

/** A source and its copy, each with files, a relative link and a nested directory. */
const treeFixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs
    .makeTempDirectoryScoped({ prefix: "axm-copy-entries-" })
    .pipe(Effect.flatMap(resolveNativeReferent));
  const source = path.join(root, "source");
  const copy = path.join(root, "copy");
  for (const directory of [source, copy]) {
    yield* fs.makeDirectory(path.join(directory, "scripts"), { recursive: true });
    for (const name of ["a.txt", "b.txt"])
      yield* fs.writeFileString(path.join(directory, name), `Original ${name}\n`);
    yield* fs.writeFileString(path.join(directory, "scripts", "run.sh"), "echo run\n");
    yield* fs.symlink("a.txt", path.join(directory, "link"));
  }
  const receipt = yield* captureCopiedDirectory(copy, source);
  if (Option.isNone(receipt)) return yield* Effect.die("the fixture copy has a receipt");
  return { fs, path, root, source, copy, receipt: receipt.value };
});

describe("copied receipt consumers", () => {
  it.effect.each([
    { name: "a modified file", canReplace: false, isCurrent: false },
    { name: "a foreign addition", canReplace: false, isCurrent: true },
  ])("decide $name from a receipt the caller already read", (scenario) =>
    Effect.gen(function* () {
      const { fs, path, source, copy, receipt } = yield* treeFixture;
      if (scenario.name === "a modified file")
        yield* fs.writeFileString(path.join(copy, "b.txt"), "Edited\n");
      if (scenario.name === "a foreign addition")
        yield* fs.writeFileString(path.join(copy, "foreign.txt"), "Foreign\n");
      expect(yield* copiedDirectoryCanReplaceWith(copy, receipt)).toBe(scenario.canReplace);
      expect(yield* copiedDirectoryIsCurrent(copy, source)).toBe(scenario.isCurrent);
      expect(yield* copiedDirectoryIsCurrentWith(copy, receipt, source)).toBe(scenario.isCurrent);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("still refuses a copied subdirectory replaced by identical contents", () =>
    Effect.gen(function* () {
      const { fs, path, root, copy, source, receipt } = yield* treeFixture;
      const scripts = path.join(copy, "scripts");
      // Keeping the original allocated gives the replacement a different inode on any host.
      yield* fs.rename(scripts, path.join(root, "scripts-replaced"));
      yield* fs.makeDirectory(scripts);
      yield* fs.writeFileString(path.join(scripts, "run.sh"), "echo run\n");
      expect(yield* copiedDirectoryIsCurrentWith(copy, receipt, source)).toBe(false);
      expect(yield* copiedDirectoryCanReplaceWith(copy, receipt)).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});

/** A package root whose nested directory holds a file and relative links to it. */
const linkedTree = (directory: string, links: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fs.makeDirectory(path.join(directory, "sub"), { recursive: true });
    yield* fs.writeFileString(path.join(directory, "sub", "a"), "payload\n");
    for (const [index, target] of links.entries())
      yield* fs.symlink(target, path.join(directory, "sub", `l${index + 1}`));
  });

const linkFixture = (sourceLinks: ReadonlyArray<string>, copyLinks: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs
      .makeTempDirectoryScoped({ prefix: "axm-copy-links-" })
      .pipe(Effect.flatMap(resolveNativeReferent));
    const source = path.join(root, "source");
    const copy = path.join(root, "copy");
    yield* linkedTree(source, sourceLinks);
    yield* linkedTree(copy, copyLinks);
    return { source, copy };
  });

describe("contained-link checks within one tree walk", () => {
  it.effect("refuses an absolute link in a source or a copy", () =>
    Effect.gen(function* () {
      const absolute = yield* linkFixture(["/absolute"], ["a"]);
      const receipt = yield* captureCopiedDirectory(absolute.copy, absolute.source);
      if (Option.isNone(receipt)) return yield* Effect.die("the fixture copy has a receipt");
      expect(
        yield* copiedDirectoryIsCurrentWith(absolute.copy, receipt.value, absolute.source),
      ).toBe(false);

      const refused = yield* linkFixture(["a"], ["/absolute"]);
      expect(
        yield* captureCopiedDirectory(refused.copy, refused.source).pipe(Effect.flip),
      ).toMatchObject({ _tag: "NativeLocationError", reason: "escape" });
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});
