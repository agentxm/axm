import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import {
  assertNativeMutationWithin,
  assertNoPhysicalOverlap,
  CanonicalNativePath,
  NativeLocationError,
  NativeResolutionRoot,
  resolveExistingNativeSpelling,
  resolveNativeEntry,
  resolveNativeReferent,
} from "./native-address.js";
import { CanonicalNativePathLive } from "./live.js";

it.effect("agrees with the listing resolver for case, Unicode, links and missing suffixes", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const temporary = yield* fs.makeTempDirectoryScoped();
    const root = yield* resolveNativeReferent(temporary);
    const names = ["MixedCase", "caf\u00e9", "cafe\u0301", "\u212aelvin"];
    for (const name of names) {
      const stored = path.join(root, name);
      yield* fs.makeDirectory(stored, { recursive: true });
      yield* fs.writeFileString(path.join(stored, "config.json"), "{}");
    }
    const alias = path.join(root, "alias");
    yield* fs.symlink(path.join(root, "MixedCase"), alias);
    const calls = yield* Ref.make<ReadonlyArray<string>>([]);
    const observedFs = {
      ...fs,
      readDirectory: (target: string) =>
        Ref.update(calls, (seen) => [...seen, target]).pipe(
          Effect.andThen(fs.readDirectory(target)),
        ),
    } satisfies FileSystem.FileSystem;
    for (const name of [...names, "mixedcase", "\u006belvin", "alias"]) {
      for (const suffix of ["config.json", "missing/future.json"]) {
        const target = path.join(root, name, suffix);
        const old = yield* resolveNativeEntry(target).pipe(
          Effect.provideService(NativeResolutionRoot, path.parse(root).root),
          Effect.result,
        );
        const current = yield* resolveNativeEntry(target).pipe(
          Effect.provideService(FileSystem.FileSystem, observedFs),
          Effect.provide(CanonicalNativePathLive),
          Effect.result,
        );
        expect(current).toEqual(old);
      }
    }
    if (process.platform === "darwin" || process.platform === "linux")
      expect(yield* Ref.get(calls)).toEqual([]);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect("agrees with listing admission for physical boundaries and changed aliases", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
    const workspace = path.join(root, "workspace");
    const contained = path.join(workspace, "contained");
    const foreign = path.join(root, "foreign");
    yield* fs.makeDirectory(contained, { recursive: true });
    yield* fs.makeDirectory(foreign);
    yield* fs.writeFileString(path.join(contained, "config.json"), "{}");
    yield* fs.writeFileString(path.join(foreign, "config.json"), "{}");
    const alias = path.join(workspace, "alias");
    yield* fs.symlink(contained, alias);
    yield* fs.symlink("missing", path.join(workspace, "dangling"));
    yield* fs.link(path.join(foreign, "config.json"), path.join(workspace, "hardlink.json"));
    const nested = path.join(workspace, "nested");
    yield* fs.makeDirectory(nested);
    yield* fs.writeFileString(path.join(nested, "axm.json"), "{}");
    const compare = (
      observation: Effect.Effect<unknown, NativeLocationError, FileSystem.FileSystem | Path.Path>,
    ) =>
      Effect.gen(function* () {
        const listing = yield* observation.pipe(
          Effect.provideService(NativeResolutionRoot, path.parse(root).root),
          Effect.result,
        );
        const native = yield* observation.pipe(
          Effect.provide(CanonicalNativePathLive),
          Effect.result,
        );
        const outcome = (result: typeof listing) =>
          result._tag === "Failure" ? result.failure.reason : result.success;
        expect(outcome(native)).toEqual(outcome(listing));
      });
    for (const target of [
      path.join(alias, "config.json"),
      path.join(alias, "missing.json"),
      path.join(workspace, "dangling", "config.json"),
      path.join(workspace, "hardlink.json"),
      path.join(nested, "future.json"),
    ])
      yield* compare(assertNativeMutationWithin(workspace, target, "content"));
    yield* compare(assertNoPhysicalOverlap(contained, path.join(alias, "copy")));
    yield* fs.remove(alias);
    yield* fs.symlink(foreign, alias);
    yield* compare(
      assertNativeMutationWithin(workspace, path.join(alias, "config.json"), "content"),
    );
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "the selected native resolver follows an existing alias once and respects changed and foreign filesystem authorities",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const left = path.join(root, "left");
      const right = path.join(root, "right");
      const alias = path.join(root, "alias");
      yield* fs.makeDirectory(left);
      yield* fs.makeDirectory(right);
      yield* fs.symlink(left, alias);
      const paired: string[] = [];
      const portable: string[] = [];
      const port = {
        ...fs,
        realPath: (file: string) =>
          Effect.sync(() => portable.push(file)).pipe(Effect.andThen(fs.realPath(file))),
      };
      const canonical = Object.assign(
        (file: string) =>
          Effect.sync(() => paired.push(file)).pipe(
            Effect.andThen(fs.realPath(file)),
            Effect.mapError(
              (cause) => new NativeLocationError({ target: file, reason: "unreadable", cause }),
            ),
          ),
        { fileSystem: port },
      );
      yield* Effect.gen(function* () {
        expect(yield* resolveNativeReferent(alias)).toBe(left);
        yield* fs.remove(alias);
        yield* fs.symlink(right, alias);
        expect(yield* resolveExistingNativeSpelling(alias)).toBe(right);
        expect(paired).toEqual([alias, alias]);
        expect(portable).toEqual([]);
        const different = { ...port, realPath: () => port.realPath(path.join(root, "absent")) };
        const refused = yield* resolveExistingNativeSpelling(alias).pipe(
          Effect.provideService(FileSystem.FileSystem, different),
          Effect.result,
        );
        expect(refused._tag).toBe("Failure");
        expect(paired).toEqual([alias, alias]);
        expect(portable).toEqual([path.join(root, "absent")]);
        portable.length = 0;
        expect(
          yield* resolveExistingNativeSpelling(alias).pipe(
            Effect.provideService(NativeResolutionRoot, root),
          ),
        ).toBe(right);
        expect(paired).toEqual([alias, alias]);
        expect(portable.length).toBeGreaterThan(0);
      }).pipe(
        Effect.provideService(CanonicalNativePath, canonical),
        Effect.provideService(FileSystem.FileSystem, port),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
);
