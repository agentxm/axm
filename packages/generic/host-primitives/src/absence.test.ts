import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { isNotFound, readFileStringIfPresent } from "./absence.js";

describe("filesystem absence", () => {
  it.effect("keeps failures other than absence typed", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      const failure = yield* readFileStringIfPresent(fs, root).pipe(Effect.flip);
      expect(isNotFound(failure)).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
