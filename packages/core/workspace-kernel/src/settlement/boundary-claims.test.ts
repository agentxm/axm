import { NativePlatformTest } from "../locations/testing.js";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Scope from "effect/Scope";

import { makeBoundaryClaims } from "./boundary-claims.js";

describe("physical boundary admission timing", () => {
  it.effect(
    "checks a repeated claim without publishing the same table and detects lost ownership",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(fs.realPath));
        const owner = path.join(root, "owner");
        const namespace = path.join(root, "runtime");
        const table = path.join(namespace, "active.json");
        let publications = 0;
        const counted = FileSystem.make({
          ...fs,
          rename: (from, to) =>
            fs.rename(from, to).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (to === table) publications++;
                }),
              ),
            ),
        });
        yield* Effect.gen(function* () {
          const claims = yield* makeBoundaryClaims(owner, namespace);
          const first = path.join(owner, "first");
          const second = path.join(owner, "second");
          const initial = publications;
          yield* claims.claim([first]);
          expect(publications - initial).toBe(1);
          yield* claims.claim([first]);
          expect(publications - initial).toBe(1);
          yield* claims.claim([first, second]);
          expect(publications - initial).toBe(2);
          expect(yield* fs.readFileString(table)).toContain(second);
          yield* fs.writeFileString(table, "[]");
          const lost = yield* claims.claim([second]).pipe(Effect.flip);
          expect(lost.cause).toBe("boundary-claim-ownership-lost");
          expect(yield* fs.readFileString(table)).toBe("[]");
          expect(publications - initial).toBe(2);
        }).pipe(Effect.scoped, Effect.provideService(FileSystem.FileSystem, counted));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a redirected namespace ancestor before creating external descendants", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temporary = yield* fs.makeTempDirectoryScoped();
      const root = yield* fs.realPath(temporary);
      const outside = path.join(root, "outside");
      yield* fs.makeDirectory(outside);
      yield* fs.writeFileString(path.join(outside, "sentinel"), "keep");
      const runtime = path.join(root, ".axm-runtime");
      yield* fs.symlink(outside, runtime);
      const result = yield* Effect.scoped(
        makeBoundaryClaims(path.join(root, "owner"), path.join(runtime, "physical-boundaries")),
      ).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readDirectory(outside)).toEqual(["sentinel"]);
      expect(yield* fs.readFileString(path.join(outside, "sentinel"))).toBe("keep");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses an admission scaffold redirected outside the coordination namespace", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temporary = yield* fs.makeTempDirectoryScoped();
      const root = yield* fs.realPath(temporary);
      const namespace = path.join(root, "runtime");
      const outside = path.join(root, "outside");
      yield* fs.makeDirectory(namespace);
      yield* fs.makeDirectory(outside);
      yield* fs.writeFileString(path.join(outside, "sentinel"), "keep");
      yield* fs.symlink(outside, path.join(namespace, "admission"));
      const result = yield* Effect.scoped(
        makeBoundaryClaims(path.join(root, "owner"), namespace),
      ).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readDirectory(outside)).toEqual(["sentinel"]);
      expect(yield* fs.readFileString(path.join(outside, "sentinel"))).toBe("keep");
      expect(yield* fs.exists(path.join(namespace, "active.json"))).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("keeps admission through lease retirement before admitting a successor", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temporary = yield* fs.makeTempDirectoryScoped();
      const root = yield* fs.realPath(temporary);
      const namespace = path.join(root, "runtime");
      const firstScope = yield* Scope.make();
      yield* Effect.addFinalizer(() => Scope.close(firstScope, Exit.void));
      const releasing = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const contending = yield* Deferred.make<void>();
      const retiring = yield* Ref.make(false);
      yield* makeBoundaryClaims(path.join(root, "first"), namespace).pipe(
        Effect.provideService(Scope.Scope, firstScope),
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          readFileString: (target, encoding) =>
            Effect.gen(function* () {
              if (
                target.startsWith(path.join(namespace, "leases") + path.sep) &&
                path.basename(target) === "holder.json" &&
                (yield* Ref.get(retiring))
              ) {
                yield* Deferred.succeed(releasing, undefined);
                yield* Deferred.await(release);
              }
              return yield* fs.readFileString(target, encoding);
            }),
        }),
      );
      yield* Ref.set(retiring, true);
      const closing = yield* Scope.close(firstScope, Exit.void).pipe(Effect.forkChild);
      yield* Effect.gen(function* () {
        yield* Deferred.await(releasing);
        const second = yield* Effect.scoped(
          makeBoundaryClaims(path.join(root, "second"), namespace).pipe(
            Effect.provideService(FileSystem.FileSystem, {
              ...fs,
              readFileString: (target, encoding) =>
                fs
                  .readFileString(target, encoding)
                  .pipe(
                    Effect.tap(() =>
                      target ===
                      path.join(
                        namespace,
                        "admission",
                        "tmp",
                        "workspace-transition.lock",
                        "holder.json",
                      )
                        ? Deferred.succeed(contending, undefined)
                        : Effect.void,
                    ),
                  ),
            }),
          ),
        ).pipe(Effect.exit, Effect.forkChild);
        const state = yield* Effect.raceFirst(
          Deferred.await(contending).pipe(Effect.as("contended")),
          Fiber.join(second).pipe(Effect.as("completed-before-retirement")),
        );
        expect(state).toBe("contended");
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(closing);
        expect(yield* Fiber.join(second)).toMatchObject({ _tag: "Success" });
      }).pipe(Effect.ensuring(Deferred.succeed(release, undefined)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
