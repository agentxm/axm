import * as Effect from "effect/Effect";
import { it } from "@effect/vitest";
import { expect } from "vitest";

import { makeMemoryFileSystem } from "./memory-file-system.js";
import { snapshotPath, snapshotTree } from "./tree-snapshot.js";

// Read-only specifications compare snapshots before and after a command; a
// snapshot that skipped links, empty directories, or bytes would pass vacuously.
it.effect("records byte-exact files, empty directories, and links without following them", () =>
  Effect.gen(function* () {
    const memory = makeMemoryFileSystem();
    memory.files.makeDirectory("/tmp/world/nested");
    memory.files.writeFile("/tmp/world/nested/binary", Uint8Array.from([0, 255, 10]));
    yield* memory.fileSystem.symlink("missing", "/tmp/world/link");

    expect(snapshotTree("/tmp/world", memory.files)).toEqual({
      link: "symlink:missing",
      nested: "directory",
      "nested/binary": "file:AP8K",
    });
    expect(snapshotPath("/tmp/world/link", memory.files)).toEqual({ ".": "symlink:missing" });
  }),
);
