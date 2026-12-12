import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { statSync } from "node:fs";
import { ReadableFileVersions } from "./file-versions.js";
import { withTransactionObservations } from "./transaction-observations.js";
import { assertNativeMutationWithin } from "./native-address.js";
import {
  admitAndCaptureContainerIdentity,
  captureContainerIdentity,
} from "./container-receipts.js";
import { NativeReadableFileVersionsTest } from "./testing.js";
import { hasForeignWorkspaceMarker } from "./workspace-markers.js";

it.effect(
  "a live parent identity confirms absent markers and refuses outside creation, replacement and dangling-link activation",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const base = yield* fs.makeTempDirectoryScoped();
      const folder = path.join(base, "vendor");
      const settings = path.join(folder, "axm.json");
      const runtime = path.join(folder, ".axm");
      const elsewhere = path.join(base, "outside");
      yield* fs.makeDirectory(folder);
      const calls: string[] = [];
      const counted = {
        ...fs,
        lstat: (file: string) =>
          Effect.sync(() => calls.push(file)).pipe(Effect.andThen(fs.lstat(file))),
        exists: (file: string) =>
          Effect.sync(() => calls.push(file)).pipe(Effect.andThen(fs.exists(file))),
      };
      const stamps: string[] = [];
      const versions = {
        fileSystem: counted,
        version: () => Effect.succeed(undefined),
        directoryEntryVersion: (dir: string) =>
          Effect.sync(() => {
            stamps.push(dir);
            const { dev, ino, ctimeNs, mtimeNs } = statSync(dir, { bigint: true });
            return { version: [dev, ino, ctimeNs, mtimeNs].join("/") };
          }),
      };
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          expect(yield* hasForeignWorkspaceMarker(folder)).toBe(false);
          expect(calls).toEqual([settings, runtime]);
          expect(yield* hasForeignWorkspaceMarker(folder)).toBe(false);
          expect(calls).toEqual([settings, runtime]);
          expect(stamps).toEqual([folder, folder, folder]);
          yield* fs.writeFileString(settings, "{}");
          expect(yield* hasForeignWorkspaceMarker(folder)).toBe(true);
          yield* fs.rename(folder, path.join(base, "old"));
          yield* fs.makeDirectory(folder);
          yield* fs.makeDirectory(runtime);
          expect(yield* hasForeignWorkspaceMarker(folder)).toBe(true);
          expect(yield* hasForeignWorkspaceMarker(folder, { allowRuntimeDirectory: true })).toBe(
            false,
          );
          yield* fs.remove(runtime);
          yield* fs.symlink(elsewhere, settings);
          expect(yield* hasForeignWorkspaceMarker(folder)).toBe(false);
          yield* fs.writeFileString(elsewhere, "{}");
          expect(yield* hasForeignWorkspaceMarker(folder)).toBe(true);
        }),
      ).pipe(
        Effect.provideService(ReadableFileVersions, versions),
        Effect.provideService(FileSystem.FileSystem, counted),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect("a positive access probe alone cannot turn a dangling link into a workspace", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped();
    const settings = path.join(directory, "axm.json");
    const target = path.join(directory, "future.json");
    yield* fs.symlink(target, settings);
    const check = hasForeignWorkspaceMarker(directory).pipe(
      Effect.provideService(FileSystem.FileSystem, {
        ...fs,
        exists: (file) => (file === settings ? Effect.succeed(true) : fs.exists(file)),
      }),
    );
    expect(yield* check).toBe(false);
    yield* fs.writeFileString(target, "{}");
    expect(yield* check).toBe(true);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "weak or different filesystem witnesses never authorize reuse of missing native markers",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const dir = yield* fs.makeTempDirectoryScoped();
      const settings = path.join(dir, "axm.json");
      const calls: string[] = [];
      const counted = {
        ...fs,
        exists: (file: string) =>
          Effect.sync(() => calls.push(file)).pipe(Effect.andThen(fs.exists(file))),
      };
      for (const fileSystem of [counted, fs]) {
        yield* withTransactionObservations(
          {},
          Effect.gen(function* () {
            expect(yield* hasForeignWorkspaceMarker(dir)).toBe(false);
            yield* fs.writeFileString(settings, "{}");
            expect(yield* hasForeignWorkspaceMarker(dir)).toBe(true);
            yield* fs.remove(settings);
          }),
        ).pipe(
          Effect.provideService(ReadableFileVersions, {
            fileSystem,
            version: () => Effect.succeed(undefined),
            directoryEntryVersion: () => Effect.succeed(undefined),
          }),
          Effect.provideService(FileSystem.FileSystem, counted),
        );
      }
      expect(calls.filter((file) => file === settings)).toHaveLength(4);
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "only required markers are inspected and a marker introduced during capture is detected",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      const settings = path.join(directory, "axm.json"),
        runtime = path.join(directory, ".axm");
      const entries: string[] = [],
        followed: string[] = [];
      const port = FileSystem.make({
        ...fs,
        lstat: (file) => Effect.sync(() => entries.push(file)).pipe(Effect.andThen(fs.lstat(file))),
        access: (file, options) =>
          Effect.sync(() => followed.push(file)).pipe(Effect.andThen(fs.access(file, options))),
      });
      let versionChecks = 0;
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          yield* fs.makeDirectory(runtime);
          expect(yield* hasForeignWorkspaceMarker(directory, { allowRuntimeDirectory: true })).toBe(
            false,
          );
          expect(followed.splice(0)).toEqual([settings]);
          expect(entries).toEqual([]);
          expect(versionChecks).toBe(0);
          expect(yield* hasForeignWorkspaceMarker(directory)).toBe(true);
          expect(entries.splice(0)).toEqual([settings, runtime]);
          expect(followed.splice(0)).toEqual([runtime]);
          yield* fs.remove(runtime);
          expect(yield* hasForeignWorkspaceMarker(directory)).toBe(true);
          expect(entries).toEqual([settings, runtime]);
          expect(followed).toEqual([settings]);
          expect(yield* fs.readFileString(settings)).toBe("foreign");
        }),
      ).pipe(
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.provideService(ReadableFileVersions, {
          fileSystem: port,
          version: () => Effect.succeed(undefined),
          directoryEntryVersion: () =>
            Effect.gen(function* () {
              if (++versionChecks === 3) {
                const wrote = yield* fs.writeFileString(settings, "foreign").pipe(Effect.result);
                expect(wrote._tag).toBe("Success");
              }
              return { version: versionChecks === 3 ? "replaced" : "original" };
            }),
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "admission stops at one genuinely missing directory and sees nested markers on the next attempt",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const base = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const vendor = path.join(base, "vendor"),
        pack = path.join(vendor, "pack");
      const parent = path.join(pack, "src"),
        target = path.join(parent, "SKILL.md");
      const settings = path.join(pack, "axm.json");
      const stamps: string[] = [],
        markerEntries: string[] = [];
      const port = FileSystem.make({
        ...fs,
        lstat: (file) =>
          fs.lstat(file).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                if (path.basename(file) === "axm.json" || path.basename(file) === ".axm")
                  markerEntries.push(file);
              }),
            ),
          ),
        access: (file, options) =>
          fs.access(file, options).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                if (path.basename(file) === "axm.json" || path.basename(file) === ".axm")
                  markerEntries.push(file);
              }),
            ),
          ),
      });
      const versions = yield* ReadableFileVersions.pipe(
        Effect.provide(NativeReadableFileVersionsTest),
      );
      const native = versions?.directoryEntryVersion;
      if (!native) return yield* Effect.die("Expected native directory identity");
      const admission = assertNativeMutationWithin(base, target);
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          expect((yield* admission).kind).toBe("absent");
          expect(stamps.splice(0)).toEqual([vendor]);
          expect(markerEntries.splice(0)).toEqual([]);
          yield* fs.makeDirectory(parent, { recursive: true });
          yield* fs.writeFileString(settings, "{}");
          const denied = yield* admission.pipe(Effect.result);
          expect(denied._tag === "Failure" && denied.failure.reason).toBe("workspace-conflict");
          expect(stamps).toContain(pack);
          expect(markerEntries).toContain(settings);
          yield* fs.remove(settings);
          yield* fs.makeDirectory(path.join(parent, ".axm"));
          const deeper = yield* admission.pipe(Effect.result);
          expect(deeper._tag === "Failure" && deeper.failure.reason).toBe("workspace-conflict");
          yield* fs.remove(path.join(parent, ".axm"));
          expect((yield* admission).kind).toBe("absent");
        }),
      ).pipe(
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.provideService(ReadableFileVersions, {
          ...versions,
          fileSystem: port,
          version: (file) => versions?.version(file) ?? Effect.succeed(undefined),
          directoryEntryVersion: (dir) =>
            Effect.sync(() => stamps.push(dir)).pipe(Effect.andThen(native(dir))),
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "a container identity consumes the same directory stat that admitted its markers and a new capture sees replacement",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem,
        path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const vendor = path.join(root, "vendor"),
        leaf = path.join(vendor, "pack"),
        target = path.join(leaf, "entry");
      yield* fs.makeDirectory(leaf, { recursive: true });
      yield* fs.writeFileString(target, "mine");
      const lookups: string[] = [];
      const port = {
        ...fs,
        stat: (file: string) =>
          Effect.suspend(() => {
            if (file === vendor) lookups.push(file);
            return fs.stat(file);
          }),
      };
      const strong = {
        fileSystem: port,
        version: () => Effect.succeed(undefined),
        directoryEntryVersion: (directory: string) =>
          Effect.sync(() => {
            const st = statSync(directory, { bigint: true });
            return {
              version: [st.dev, st.ino, st.ctimeNs, st.mtimeNs].join("/"),
              referent: {
                type: "Directory" as const,
                device: String(st.dev),
                inode: String(st.ino),
                mode: Number(st.mode),
                birthtime: st.birthtime.getTime(),
              },
            };
          }),
      };
      const proof = { nativeRoot: root, ownerRoot: root, target };
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          const independent = yield* captureContainerIdentity(proof).pipe(
            Effect.provideService(ReadableFileVersions, undefined),
          );
          expect(lookups.splice(0)).toEqual([vendor]);
          const shared = yield* captureContainerIdentity(proof);
          expect(shared).toEqual(independent);
          expect(lookups.splice(0)).toEqual([]);
          expect((yield* admitAndCaptureContainerIdentity(proof)).identity).toEqual(independent);
          expect(lookups.splice(0)).toEqual([]);
          yield* fs.rename(vendor, vendor + "-original");
          yield* fs.makeDirectory(vendor);
          yield* fs.rename(path.join(vendor + "-original", "pack"), leaf);
          const replacement = yield* captureContainerIdentity(proof);
          expect(replacement.entry).toEqual(independent.entry);
          expect(replacement.parents.find((item) => item.path === vendor)).not.toEqual(
            independent.parents.find((item) => item.path === vendor),
          );
          yield* fs.writeFileString(path.join(vendor, "axm.json"), "{}");
          expect(yield* captureContainerIdentity(proof).pipe(Effect.flip)).toMatchObject({
            reason: "workspace-conflict",
          });
        }),
      ).pipe(
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.provideService(ReadableFileVersions, strong),
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
