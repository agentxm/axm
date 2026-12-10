import { NativePlatformTest } from "../locations/testing.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { NativeWriteAuthorityLive } from "../projection/live.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import { createCanonicalDirectory } from "./canonical-directory.js";
import { PackageMaterializationFailed } from "./errors.js";
import { prepareCanonicalParents, retireCanonicalDirectory } from "./canonical-parent-receipts.js";

describe("canonical parent creation receipts", () => {
  it.effect.each(["receipt", "sibling"] as const)(
    "a replaced canonical parent withholds authority from the next %s",
    (boundary) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const foreign = yield* fs.makeTempDirectoryScoped();
        const parent = path.join(root, "skills");
        const first = path.join(parent, "first");
        const store = path.join(root, ".axm", "projection-containers.json");
        const authority = NativeWriteAuthorityLive.pipe(
          Layer.provide(
            Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
          ),
        );
        yield* Effect.gen(function* () {
          const recordFirst = yield* prepareCanonicalParents({
            canonicalPath: first,
            eligible: true,
          });
          // The staged directory already occupies its canonical name before receipt issuance.
          yield* fs.makeDirectory(first + ".axm-staging");
          yield* fs.rename(first + ".axm-staging", first);
          if (boundary === "sibling") yield* recordFirst;
          const receipt = (yield* fs.exists(store)) ? yield* fs.readFileString(store) : undefined;
          yield* fs.rename(parent, parent + "-previous");
          yield* fs.symlink(foreign, parent);
          yield* fs.makeDirectory(path.join(foreign, "first"));
          const next =
            boundary === "receipt"
              ? recordFirst
              : prepareCanonicalParents({
                  canonicalPath: path.join(parent, "second"),
                  eligible: true,
                }).pipe(Effect.asVoid);
          expect((yield* Effect.result(next))._tag).toBe("Failure");
          expect(yield* fs.readDirectory(foreign)).toEqual(["first"]);
          expect(yield* fs.readDirectory(parent + "-previous")).toEqual(["first"]);
          expect((yield* fs.exists(store)) ? yield* fs.readFileString(store) : undefined).toBe(
            receipt,
          );
        }).pipe(Effect.provide(authority));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("retains a foreign sibling within an eligible created parent", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const canonicalPath = path.join(root, "registry", "@acme", "rules", "guide");
      const foreignPath = path.join(root, "registry", "foreign.txt");
      const authority = NativeWriteAuthorityLive.pipe(
        Layer.provide(
          Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
        ),
      );
      yield* Effect.gen(function* () {
        yield* createCanonicalDirectory({
          baseDir: root,
          canonicalPath,
          subject: "Rule",
          prepareParents: prepareCanonicalParents({ canonicalPath, eligible: true }),
          populate: (staged) =>
            fs.writeFileString(path.join(staged, "rule.json"), "{}").pipe(
              Effect.mapError(
                (cause) =>
                  new PackageMaterializationFailed({
                    path: staged,
                    step: "prepare-staging",
                    cause,
                  }),
              ),
            ),
        });
        yield* fs.writeFileString(foreignPath, "foreign");
        yield* retireCanonicalDirectory(canonicalPath);
      }).pipe(Effect.provide(authority));
      expect(yield* fs.readFileString(foreignPath)).toBe("foreign");
      expect(yield* fs.exists(path.join(root, "registry", "@acme"))).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
