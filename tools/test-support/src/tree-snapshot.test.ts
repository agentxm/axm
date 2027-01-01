import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { makeMemoryFileSystem, snapshotProtectedState, snapshotTree } from "./index.js";

it.effect("records exact bytes, empty directories and link targets without following them", () =>
  Effect.gen(function* () {
    const { files, fileSystem } = makeMemoryFileSystem();
    files.makeDirectory("/tmp/world/nested/empty");
    files.writeFile("/tmp/world/nested/binary", Uint8Array.from([0, 255, 10]));
    yield* fileSystem.symlink("missing", "/tmp/world/dangling");
    yield* fileSystem.symlink("nested", "/tmp/world/live");

    expect(snapshotTree("/tmp/world", files)).toEqual({
      dangling: "symlink:missing",
      live: "symlink:nested",
      nested: "directory",
      "nested/binary": "file:AP8K",
      "nested/empty": "directory",
    });
    expect(snapshotProtectedState("/tmp/world", ["live", "dangling"], files)).toEqual({
      live: { ".": "symlink:nested" },
      dangling: { ".": "symlink:missing" },
    });
  }),
);

it("returns an empty tree for an absent root or a file", () => {
  const { files } = makeMemoryFileSystem();
  files.writeFile("/tmp/file", "present");
  expect(snapshotTree("/tmp/missing", files)).toEqual({});
  expect(snapshotTree("/tmp/file", files)).toEqual({});
});

it("propagates an unreadable file so a preview cannot pass on incomplete evidence", () => {
  const { files } = makeMemoryFileSystem();
  files.makeDirectory("/tmp/world");
  files.writeFile("/tmp/world/axm.lock", "present");
  const failure = new Error("lockfile unreadable");
  const unreadable = {
    ...files,
    readFile: () => {
      throw failure;
    },
  };
  expect(() => snapshotTree("/tmp/world", unreadable)).toThrow(failure);
  expect(() => snapshotProtectedState("/tmp/world", ["axm.lock"], unreadable)).toThrow(failure);
});
