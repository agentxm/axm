import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

import { makeMemoryFileSystem, makeNativeFileStore, snapshotTree } from "./index.js";

for (const mode of ["disk", "memory"] as const) {
  describe(`filesystem contract (${mode})`, () => {
    it.effect("observes directories, files, and links alike", () =>
      Effect.gen(function* () {
        const memory = makeMemoryFileSystem();
        const fs =
          mode === "memory"
            ? memory.fileSystem
            : yield* FileSystem.FileSystem.pipe(Effect.provide(NodeFileSystem.layer));
        const files = mode === "memory" ? memory.files : makeNativeFileStore();
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-store-contract-" });
        yield* fs.makeDirectory(`${root}/directory`);
        yield* fs.writeFileString(`${root}/file`, "content");
        yield* fs.symlink("file", `${root}/link`);

        expect((yield* fs.readDirectory(root)).sort()).toEqual(["directory", "file", "link"]);
        expect((yield* fs.stat(`${root}/directory`)).type).toBe("Directory");
        expect(files.type(`${root}/directory`)).toBe("directory");
        expect(files.type(`${root}/file`)).toBe("file");
        expect(files.type(`${root}/link`)).toBe("symlink");
        expect(files.type(`${root}/absent`)).toBeUndefined();
        expect(snapshotTree(root, files)).toEqual({
          directory: "directory",
          file: "file:Y29udGVudA==",
          link: "symlink:file",
        });
        expect(memory.failures).toEqual([]);
      }),
    );
  });
}
