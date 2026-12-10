import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { computePackageContentHash } from "./package-hash.js";

layer(NodeServices.layer)("package content hashing", (it) => {
  it.effect("distinguishes paths and contents that collide with newline delimiters", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const first = yield* fs.makeTempDirectoryScoped();
      const second = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(path.join(first, "a"), "b");
      yield* fs.writeFileString(path.join(first, "c"), "");
      yield* fs.writeFileString(path.join(second, "a"), "b\nc\n");

      expect(yield* computePackageContentHash(first)).not.toBe(
        yield* computePackageContentHash(second),
      );
    }).pipe(Effect.scoped),
  );

  it.effect("changes when a nested subdirectory file changes", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.makeDirectory(path.join(root, "sub"));
      yield* fs.writeFileString(path.join(root, "SKILL.md"), "# skill\n");
      yield* fs.writeFileString(path.join(root, "sub", "nested.md"), "v1");
      const before = yield* computePackageContentHash(root);
      yield* fs.writeFileString(path.join(root, "sub", "nested.md"), "v2");

      expect(yield* computePackageContentHash(root)).not.toBe(before);
    }).pipe(Effect.scoped),
  );

  it.effect("hashes dangling links and directory cycles without following them", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.symlink("absent", path.join(root, "dangling"));
      yield* fs.symlink(".", path.join(root, "cycle"));
      const first = yield* computePackageContentHash(root);
      yield* fs.remove(path.join(root, "dangling"));
      yield* fs.symlink("different", path.join(root, "dangling"));
      expect(yield* computePackageContentHash(root)).not.toBe(first);
    }).pipe(Effect.scoped),
  );

  it.effect(
    "hashing published regular files reads other files once and reopens replaced inputs for the next decision",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const source = path.join(root, "src/SKILL.md");
        const manifest = path.join(root, "skill.json");
        yield* fs.makeDirectory(path.dirname(source), { recursive: true });
        yield* fs.writeFileString(source, "one");
        yield* fs.writeFileString(manifest, "{}");
        const original = yield* computePackageContentHash(root);
        const bytes = yield* fs.readFile(source);
        const reads: string[] = [];
        const observed = {
          ...fs,
          readFile: (file: string) =>
            Effect.sync(() => {
              reads.push(file);
            }).pipe(Effect.andThen(fs.readFile(file))),
        };
        const first = yield* computePackageContentHash(root, {
          regularFiles: new Map([["src/SKILL.md", bytes]]),
        }).pipe(Effect.provideService(FileSystem.FileSystem, observed));
        expect(first).toBe(original);
        expect(reads).toEqual([manifest]);
        yield* fs.writeFileString(source, "two");
        reads.length = 0;
        const next = yield* computePackageContentHash(root).pipe(
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(next).not.toBe(original);
        expect(reads.sort()).toEqual([manifest, source].sort());
      }).pipe(Effect.scoped),
  );

  /** A package whose root manifest and fixture hold bytes that do not round-trip through text. */
  const awkwardPackage = Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* fs.writeFile(
      path.join(root, "hook.json"),
      new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('{"a":1}')]),
    );
    yield* fs.makeDirectory(path.join(root, "fixtures"));
    yield* fs.writeFile(
      path.join(root, "fixtures", "input.json"),
      new Uint8Array([0x22, 0xff, 0x22]),
    );
    return root;
  });

  it.effect("frames supplied bytes only for a regular file at the package root", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* awkwardPackage;
      const other = new TextEncoder().encode("other");
      const plain = yield* computePackageContentHash(root);
      // Bytes framed in place of a regular root file are what the hash covers.
      expect(
        yield* computePackageContentHash(root, { rootFile: { name: "hook.json", bytes: other } }),
      ).not.toBe(plain);
      // A nested file of the same name and a linked root entry are read as usual.
      expect(
        yield* computePackageContentHash(root, {
          rootFile: { name: "input.json", bytes: other },
        }),
      ).toBe(plain);
      yield* fs.rename(path.join(root, "hook.json"), path.join(root, "fixtures", "hook.json"));
      yield* fs.symlink("fixtures/hook.json", path.join(root, "hook.json"));
      const linked = yield* computePackageContentHash(root);
      const received: Array<string> = [];
      expect(
        yield* computePackageContentHash(root, {
          rootFile: { name: "hook.json", bytes: other },
          decodeText: { entries: ["hook.json"], receive: (relative) => received.push(relative) },
        }),
      ).toBe(linked);
      expect(received).toEqual([]);
    }).pipe(Effect.scoped),
  );
});
