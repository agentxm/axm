import { describe, expect, it } from "@effect/vitest";
import * as ByteSize from "effect/ByteSize";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";

import { nativeInode, nativeLinkIdentity } from "./native-inode.js";

const linkInfo = {
  type: "SymbolicLink",
  mtime: Option.none(),
  atime: Option.none(),
  birthtime: Option.some(new Date("2030-01-01T00:00:00Z")),
  dev: 9007199254740993n,
  ino: Option.some(9007199254740995n),
  mode: 0o120777,
  nlink: Option.some(1n),
  uid: Option.none(),
  gid: Option.none(),
  rdev: Option.none(),
  size: ByteSize.bytes(0),
  blksize: Option.none(),
  blocks: Option.none(),
} satisfies FileSystem.File.Info;

describe("native identity metadata", () => {
  it("keeps inode precision and represents unavailable identity as absence", () => {
    expect(nativeInode(linkInfo)).toEqual(Option.some("9007199254740995"));
    expect(nativeInode({ ...linkInfo, ino: Option.none() })).toEqual(Option.none());
    expect(nativeInode({ ...linkInfo, ino: Option.some(0n) })).toEqual(Option.none());
  });

  it.effect("withholds link identity for a zero birthtime", () =>
    Effect.gen(function* () {
      const info = { ...linkInfo, birthtime: Option.some(new Date(0)) };
      expect(
        yield* nativeLinkIdentity("/captured/link").pipe(
          Effect.provideService(
            FileSystem.FileSystem,
            FileSystem.makeNoop({ lstat: () => Effect.succeed(info) }),
          ),
        ),
      ).toEqual(Option.none());
    }),
  );
});
