import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Stream from "effect/Stream";

// The platform digest API takes a complete buffer. Stream the large native
// executables through one incremental SHA-256 state per open file instead.
export const sha256File = (fs: FileSystem.FileSystem, file: string) =>
  fs.stream(file).pipe(
    Stream.runFold(
      () => createHash("sha256"),
      (hash, chunk) => hash.update(chunk),
    ),
    Effect.map((hash) => hash.digest("hex")),
  );
