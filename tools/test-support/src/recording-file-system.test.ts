import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Stream from "effect/Stream";

import { makeRecordingFileSystem } from "./index.js";

// The case runs against the host filesystem in a scoped temporary directory,
// because the claims concern what the wrapped primitives physically perform.
const nodeFileSystem = FileSystem.FileSystem.pipe(Effect.provide(NodeFileSystem.layer));

const recordingWorld = Effect.gen(function* () {
  const base = yield* nodeFileSystem;
  const root = yield* base.makeTempDirectoryScoped({ prefix: "axm-recording-fs-" });
  return { root, ...makeRecordingFileSystem(base) };
});

const bytes = (text: string) => new TextEncoder().encode(text);

describe("recording filesystem", () => {
  // Consumers assert that a path was never read or written; those assertions
  // pass vacuously if a derived operation or a failed read escapes the record.
  it.effect("attributes derived and failed content reads and writes to their paths", () =>
    Effect.gen(function* () {
      const { root, fileSystem: fs, recording } = yield* recordingWorld;
      const file = `${root}/settings.json`;
      const streamed = `${root}/streamed`;
      const missing = `${root}/missing`;

      yield* fs.writeFileString(file, "hello");
      expect(yield* fs.readFileString(file)).toBe("hello");
      yield* Stream.make(bytes("ab"), bytes("cde")).pipe(Stream.run(fs.sink(streamed)));
      const chunks = yield* fs.stream(streamed).pipe(Stream.runCollect);
      expect(chunks.map((chunk) => new TextDecoder().decode(chunk)).join("")).toBe("abcde");
      const failed = yield* Effect.flip(fs.readFile(missing));
      expect(failed.reason._tag).toBe("NotFound");

      expect(recording.contentReads(file)).toBe(1);
      expect(recording.writes(file)).toBe(1);
      expect(recording.contentReads(streamed)).toBeGreaterThan(0);
      expect(recording.writes(streamed)).toBeGreaterThan(0);
      expect(recording.contentReads(missing)).toBe(1);
    }),
  );
});
