import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { copyExtensionDirectory, observeCopySource } from "./copy-directory.js";

/** A recursive walk of `root` with each entry's link value, as a caller takes one. */
const walk = (root: string) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const entries = yield* fileSystem.readDirectory(root, { recursive: true });
    const listing = yield* Effect.forEach(entries, (relativePath) =>
      fileSystem.readLink(path.join(root, relativePath)).pipe(
        Effect.option,
        Effect.map((link) => [relativePath, link] as const),
      ),
    );
    return yield* observeCopySource(root, listing);
  });

/** Every entry under `root`, with its kind and its link value or file content. */
const snapshot = (root: string): Array<string> =>
  [...fs.readdirSync(root, { recursive: true, encoding: "utf8" })].sort().map((relative) => {
    const entry = path.join(root, relative);
    const info = fs.lstatSync(entry);
    if (info.isSymbolicLink()) return `${relative} -> ${fs.readlinkSync(entry)}`;
    if (info.isDirectory()) return `${relative}/`;
    return `${relative}: ${fs.readFileSync(entry, "utf8")}`;
  });

describe("copyExtensionDirectory with a walk of its source", () => {
  let tmpDir: string;
  let src: string;

  beforeEach(() => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "copy-observed-")));
    src = path.join(tmpDir, "src");
    for (const [relative, content] of [
      ["SKILL.md", "# Skill"],
      ["README.md", "readme"],
      ["_private.md", "private"],
      ["nested/a.md", "a"],
      [".git/HEAD", "ref"],
    ] as const) {
      fs.mkdirSync(path.dirname(path.join(src, relative)), { recursive: true });
      fs.writeFileSync(path.join(src, relative), content);
    }
    fs.mkdirSync(path.join(src, "empty"));
    fs.symlinkSync("SKILL.md", path.join(src, "alias.md"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const copy = (dest: string, observeFrom: string | undefined) =>
    Effect.gen(function* () {
      const sourceObservation = observeFrom === undefined ? undefined : yield* walk(observeFrom);
      yield* copyExtensionDirectory(
        src,
        dest,
        sourceObservation === undefined ? undefined : { sourceObservation },
      );
    }).pipe(Effect.provide(NodeServices.layer));

  it.effect("copies the same tree from a walk of its source as from a live scan", () =>
    Effect.gen(function* () {
      yield* copy(path.join(tmpDir, "live"), undefined);
      yield* copy(path.join(tmpDir, "observed"), src);

      expect(snapshot(path.join(tmpDir, "observed"))).toEqual(snapshot(path.join(tmpDir, "live")));
    }),
  );
});
