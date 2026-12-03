import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { reviewLocalDiagnostic } from "./diagnostic-record.js";

describe("reviewed local diagnostic export", () => {
  it.effect("refuses an ID that would select a file outside the diagnostics directory", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const directory = yield* fs.makeTempDirectoryScoped();
        const refused = yield* reviewLocalDiagnostic("../other", directory).pipe(Effect.flip);
        expect(refused).toMatchObject({ _tag: "AppError", code: "usage" });
      }),
    ).pipe(Effect.provide(NodeServices.layer)),
  );
});
