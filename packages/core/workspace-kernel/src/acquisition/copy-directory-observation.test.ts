import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { CanonicalNativePathLive } from "../locations/live.js";
import { measureAcquiredTree } from "./measure-acquired-tree.js";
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

  it.effect(
    "the admitted copy selects current directory members, file sizes and link targets after scratch measurement",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const listed: string[] = [];
        const counted = FileSystem.make({
          ...host,
          readDirectoryEntries: (file) =>
            Effect.suspend(() => {
              if (file === src || file.startsWith(src + path.sep)) listed.push(file);
              return host.readDirectoryEntries(file);
            }),
        });
        yield* Effect.gen(function* () {
          const measured = yield* measureAcquiredTree(src);
          expect(measured.entries).toBeGreaterThan(0);
          listed.length = 0;
          yield* copyExtensionDirectory(src, path.join(tmpDir, "confirmed"));
          expect(listed.filter((file) => file === src)).toHaveLength(1);
          expect(listed.filter((file) => file === path.join(src, "nested"))).toHaveLength(1);
          listed.length = 0;
          fs.writeFileSync(path.join(src, "nested", "added.md"), "current");
          const maxBytes = measured.bytes + Buffer.byteLength("current");
          yield* copyExtensionDirectory(src, path.join(tmpDir, "changed"), { maxBytes });
          expect(listed.filter((file) => file === path.join(src, "nested"))).toHaveLength(1);
          expect(fs.readFileSync(path.join(tmpDir, "changed", "nested", "added.md"), "utf8")).toBe(
            "current",
          );
          fs.writeFileSync(path.join(src, "nested", "added.md"), "x".repeat(maxBytes + 1));
          expect(
            yield* copyExtensionDirectory(src, path.join(tmpDir, "limited"), { maxBytes }).pipe(
              Effect.flip,
            ),
          ).toMatchObject({
            _tag: "DirectoryCopyLimitExceeded",
            resource: "bytes",
            limit: maxBytes,
          });
          expect(fs.existsSync(path.join(tmpDir, "limited"))).toBe(false);
          fs.unlinkSync(path.join(src, "alias.md"));
          fs.symlinkSync("../outside", path.join(src, "alias.md"));
          expect(
            yield* copyExtensionDirectory(src, path.join(tmpDir, "unsafe")).pipe(Effect.flip),
          ).toMatchObject({
            _tag: "NativeLocationError",
            reason: "escape",
            target: path.join(src, "alias.md"),
          });
          expect(fs.existsSync(path.join(tmpDir, "unsafe", "alias.md"))).toBe(false);
        }).pipe(
          Effect.provide(
            Layer.provideMerge(
              CanonicalNativePathLive,
              Layer.succeed(FileSystem.FileSystem, counted),
            ),
          ),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
  );
  it.effect.each(["redirect", "directory"] as const)(
    "refuses a destination root replaced by a %s while checking a missing child",
    (replacement) =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const destination = path.join(tmpDir, "destination");
        const original = path.join(tmpDir, "original-destination");
        const branch = path.join(src, "empty");
        fs.mkdirSync(destination);
        let swapped = false;
        const fileSystem = FileSystem.make({
          ...host,
          lstat: (target) =>
            Effect.suspend(() => {
              if (!swapped && target.startsWith(destination + path.sep)) {
                fs.renameSync(destination, original);
                if (replacement === "redirect") fs.symlinkSync(branch, destination);
                else fs.mkdirSync(destination);
                swapped = true;
              }
              return host.lstat(target);
            }),
        });
        const result = yield* copyExtensionDirectory(src, destination).pipe(
          Effect.result,
          Effect.provide(
            Layer.provideMerge(
              CanonicalNativePathLive,
              Layer.succeed(FileSystem.FileSystem, fileSystem),
            ),
          ),
        );
        expect(swapped).toBe(true);
        expect(result._tag).toBe("Failure");
        expect(fs.readdirSync(branch)).toEqual([]);
        expect(fs.readdirSync(original)).toEqual([]);
        expect(fs.readdirSync(destination)).toEqual([]);
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "selects each listed file once and refuses a replacement before writing its target",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const leaf = path.join(src, "SKILL.md");
        fs.unlinkSync(path.join(src, "alias.md"));
        const ordinary = path.join(tmpDir, "ordinary");
        const changed = path.join(tmpDir, "changed");
        let selections = 0;
        let replace = false;
        const fileSystem = FileSystem.make({
          ...host,
          readDirectoryEntries: (directory) =>
            host.readDirectoryEntries(directory).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (replace && directory === src) {
                    fs.renameSync(leaf, path.join(tmpDir, "original"));
                    fs.symlinkSync(path.join(tmpDir, "original"), leaf);
                  }
                }),
              ),
            ),
          lstat: (file) =>
            Effect.suspend(() => {
              if (file === leaf) selections++;
              return host.lstat(file);
            }),
        });
        yield* Effect.gen(function* () {
          yield* copyExtensionDirectory(src, ordinary);
          expect(selections).toBe(1);
          expect(fs.readFileSync(path.join(ordinary, "SKILL.md"), "utf8")).toEqual("# Skill");
          replace = true;
          expect(yield* copyExtensionDirectory(src, changed).pipe(Effect.flip)).toMatchObject({
            _tag: "NativeLocationError",
            target: leaf,
            reason: "unreadable",
          });
          expect(fs.existsSync(changed)).toBe(false);
          expect(fs.readFileSync(path.join(tmpDir, "original"), "utf8")).toBe("# Skill");
        }).pipe(
          Effect.provide(
            Layer.provideMerge(
              CanonicalNativePathLive,
              Layer.succeed(FileSystem.FileSystem, fileSystem),
            ),
          ),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("copies the same tree from a walk of its source as from a live scan", () =>
    Effect.gen(function* () {
      yield* copy(path.join(tmpDir, "live"), undefined);
      yield* copy(path.join(tmpDir, "observed"), src);

      expect(snapshot(path.join(tmpDir, "observed"))).toEqual(snapshot(path.join(tmpDir, "live")));
    }),
  );
});
