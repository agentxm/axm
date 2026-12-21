import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { MAX_ACQUIRED_TREE_ENTRIES, measureAcquiredTree } from "./index.js";

describe("Acquired tree measurement", () => {
  it("declares a finite positive entry limit", () => {
    expect(Number.isSafeInteger(MAX_ACQUIRED_TREE_ENTRIES)).toBe(true);
    expect(MAX_ACQUIRED_TREE_ENTRIES).toBeGreaterThan(0);
  });

  it.effect("refuses a tree over the byte limit", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-acquired-bytes-" });
      yield* fs.writeFile(path.join(root, "large.txt"), new TextEncoder().encode("five!"));
      const failure = yield* measureAcquiredTree(root, { maxBytes: 4 }).pipe(Effect.flip);
      expect(failure._tag).toBe("AcquiredTreeLimitExceeded");
      if (failure._tag === "AcquiredTreeLimitExceeded") expect(failure.resource).toBe("bytes");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a tree over the entry limit", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-acquired-entries-" });
      yield* fs.writeFile(path.join(root, "one.txt"), new Uint8Array([1]));
      yield* fs.writeFile(path.join(root, "two.txt"), new Uint8Array([2]));
      const failure = yield* measureAcquiredTree(root, { maxEntries: 1 }).pipe(Effect.flip);
      expect(failure._tag).toBe("AcquiredTreeLimitExceeded");
      if (failure._tag === "AcquiredTreeLimitExceeded") expect(failure.resource).toBe("entries");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect("counts link entries without expanding a contained directory cycle", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-acquired-links-" });
      yield* fs.writeFile(path.join(root, "one.txt"), new Uint8Array([1]));
      yield* fs.symlink(".", path.join(root, "self"));
      expect(yield* measureAcquiredTree(root, { maxBytes: 2, maxEntries: 2 })).toEqual({
        bytes: 2,
        entries: 2,
      });
      const failure = yield* measureAcquiredTree(root, { maxBytes: 1 }).pipe(Effect.flip);
      expect(failure._tag).toBe("AcquiredTreeLimitExceeded");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
