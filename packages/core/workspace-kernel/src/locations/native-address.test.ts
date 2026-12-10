import { realpath } from "node:fs/promises";
import * as NodePath from "@effect/platform-node/NodePath";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";

import {
  assertNativeMutationWithin,
  CanonicalNativePath,
  NativeLocationError,
  pathsOverlap,
  resolveExistingNativeSpelling,
  resolveNativeEntry,
  resolveNativeReferent,
} from "./native-address.js";
import { observationViewLayer } from "./observation-view.js";

// Model realPath preserving caller spelling on both path syntaxes.
// Native process CI separately establishes behavior on the real volume.
describe("physical spelling", () => {
  for (const syntax of ["posix", "win32"] as const) {
    const pathLayer = syntax === "win32" ? NodePath.layerWin32 : NodePath.layerPosix;
    for (const sensitive of [false, true]) {
      it.effect(
        `preserves ${syntax} physical case identity on a ${sensitive ? "sensitive" : "folding"} volume`,
        () =>
          Effect.gen(function* () {
            const host = yield* FileSystem.FileSystem;
            const hostPath = yield* Path.Path;
            const root = yield* host.makeTempDirectoryScoped();
            const upper = hostPath.join(root, "upper");
            const lower = hostPath.join(root, "lower");
            yield* host.makeDirectory(upper);
            yield* host.makeDirectory(lower);
            const upperInfo = yield* host.stat(upper);
            const lowerInfo = yield* host.stat(lower);
            const path = yield* Path.Path.pipe(Effect.provide(pathLayer));
            const volume = syntax === "win32" ? "C:\\" : "/";
            const repo = path.join(volume, "Repo");
            const upperAgents = path.join(repo, ".Agents");
            const lowerAgents = path.join(repo, ".agents");
            const fs = FileSystem.makeNoop({
              realPath: (target) => Effect.succeed(target),
              readDirectory: (target) =>
                Effect.succeed(
                  target === volume
                    ? ["Repo"]
                    : target === repo
                      ? sensitive
                        ? [".Agents", ".agents"]
                        : [".Agents"]
                      : ["skills"],
                ),
              stat: (target) =>
                Effect.succeed(sensitive && target.startsWith(lowerAgents) ? lowerInfo : upperInfo),
            });
            const observed = yield* resolveNativeReferent(path.join(lowerAgents, "skills")).pipe(
              Effect.provideService(FileSystem.FileSystem, fs),
              Effect.provide(pathLayer),
            );
            expect(observed).toBe(path.join(sensitive ? lowerAgents : upperAgents, "skills"));
            const canonicalPort = (target: string) =>
              Effect.succeed(
                !sensitive && target.startsWith(lowerAgents)
                  ? upperAgents + target.slice(lowerAgents.length)
                  : target,
              );
            const fromPort = yield* resolveNativeReferent(path.join(lowerAgents, "skills")).pipe(
              Effect.provideService(CanonicalNativePath, canonicalPort),
              Effect.provideService(FileSystem.FileSystem, fs),
              Effect.provide(pathLayer),
            );
            expect(fromPort).toBe(observed);
            for (const port of [undefined, canonicalPort]) {
              const strict = yield* resolveExistingNativeSpelling(
                path.join(lowerAgents, "skills"),
              ).pipe(
                Effect.provideService(CanonicalNativePath, port),
                Effect.provideService(FileSystem.FileSystem, fs),
                Effect.provide(pathLayer),
              );
              expect(strict).toBe(observed);
            }
            // Path syntax alone must never merge distinct or not-yet-created spellings.
            expect(pathsOverlap(path, upperAgents, lowerAgents)).toBe(false);
            const boundary = yield* assertNativeMutationWithin(
              upperAgents,
              path.join(lowerAgents, "skills"),
            ).pipe(
              Effect.result,
              Effect.provideService(FileSystem.FileSystem, fs),
              Effect.provide(pathLayer),
            );
            expect(boundary._tag).toBe(sensitive ? "Failure" : "Success");
            if (boundary._tag === "Failure") expect(boundary.failure.reason).toBe("escape");
          }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
      );
    }
  }

  it.effect("resolves a short-name spelling through the directory's actual entry identity", () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.makeTempDirectoryScoped();
      const other = path.join(root, "other");
      yield* host.makeDirectory(other);
      const ownerInfo = yield* host.stat(root);
      const otherInfo = yield* host.stat(other);
      const fs = FileSystem.makeNoop({
        realPath: (target) => Effect.succeed(target),
        readDirectory: (target) =>
          Effect.succeed(
            target === "C:\\"
              ? ["Users"]
              : target === "C:\\Users"
                ? ["RunnerAdmin", "Other"]
                : ["Project"],
          ),
        stat: (target) => Effect.succeed(target.endsWith("\\Other") ? otherInfo : ownerInfo),
      });
      const observed = yield* resolveNativeReferent("C:\\Users\\RUNNER~1\\Project").pipe(
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.provide(NodePath.layerWin32),
      );
      expect(observed).toBe("C:\\Users\\RunnerAdmin\\Project");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect(
    "normalizes a captured win32 namespace without reading outside its filesystem capability",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const root = yield* host.makeTempDirectoryScoped();
        const info = yield* host.stat(root);
        const path = yield* Path.Path.pipe(Effect.provide(NodePath.layerWin32));
        const volume = "C:\\";
        const captured = path.join(volume, "Captured");
        const fs = FileSystem.makeNoop({
          realPath: (target) => Effect.succeed(target),
          readLink: (target) =>
            Effect.fail(
              PlatformError.systemError({
                _tag: "Unknown",
                module: "FileSystem",
                method: "readLink",
                pathOrDescriptor: target,
                cause: { code: "EINVAL" },
              }),
            ),
          stat: () => Effect.succeed(info),
          readDirectory: (target) =>
            target === captured
              ? Effect.succeed([".Agents"])
              : target === path.join(captured, ".Agents")
                ? Effect.succeed(["skills"])
                : Effect.fail(
                    PlatformError.systemError({
                      _tag: "PermissionDenied",
                      module: "FileSystem",
                      method: "readDirectory",
                      pathOrDescriptor: target,
                    }),
                  ),
        });
        const observed = yield* Effect.gen(function* () {
          const selected = yield* FileSystem.FileSystem;
          const sibling = yield* selected
            .realPath(path.join(volume, "captured", ".Agents", "skills"))
            .pipe(Effect.result);
          expect(sibling._tag).toBe("Failure");
          if (sibling._tag === "Failure")
            expect(sibling.failure.reason._tag).toBe("PermissionDenied");
          return yield* resolveNativeReferent(path.join(captured, ".agents", "skills"));
        }).pipe(
          Effect.provide(
            observationViewLayer({
              kind: "git-index",
              readRoot: captured,
              displayRoot: path.join(volume, "Live"),
              fingerprint: "captured-index",
            }),
          ),
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provide(NodePath.layerWin32),
        );
        expect(observed).toBe(path.join(captured, ".Agents", "skills"));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

it.effect("one no-follow status decides an ordinary or absent native leaf", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
    const leaf = path.join(root, "selected");
    const calls: string[] = [];
    const observed = FileSystem.make({
      ...fs,
      lstat: (file) => {
        if (file === leaf) calls.push("lstat");
        return fs.lstat(file);
      },
      stat: (file) => {
        if (file === leaf) calls.push("stat");
        return fs.stat(file);
      },
      readLink: (file) => {
        if (file === leaf) calls.push("readlink");
        return fs.readLink(file);
      },
    });
    const read = resolveNativeEntry(leaf).pipe(
      Effect.provideService(FileSystem.FileSystem, observed),
    );
    expect((yield* read).kind).toBe("absent");
    expect(calls).toEqual(["lstat"]);
    yield* fs.writeFileString(leaf, "appeared");
    expect((yield* read).kind).toBe("file");
    expect(calls).toEqual(["lstat", "lstat"]);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "reads a symlink entry once per address and observes its new target at a later admission",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const file = path.join(root, "entry");
      const first = path.join(root, "first");
      const next = path.join(root, "next");
      yield* fs.writeFileString(first, "one");
      yield* fs.writeFileString(next, "two");
      yield* fs.symlink(first, file);
      let entries = 0;
      const observed = FileSystem.make({
        ...fs,
        readLink: (target) =>
          Effect.suspend(() => {
            if (target === file) entries++;
            return fs.readLink(target);
          }),
      });
      const address = resolveNativeEntry(file).pipe(
        Effect.provideService(FileSystem.FileSystem, observed),
      );
      expect((yield* address).linkTarget).toBe(first);
      expect(entries).toBe(1);
      yield* fs.remove(file);
      yield* fs.symlink(next, file);
      expect((yield* address).linkTarget).toBe(next);
      expect(entries).toBe(2);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "a native admission of the root itself resolves its current referent once per selection",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem,
        path = yield* Path.Path;
      const temp = yield* fs.makeTempDirectoryScoped(),
        root = yield* fs.realPath(temp);
      const target = path.join(root, "selected");
      yield* fs.makeDirectory(target);
      const calls: string[] = [];
      const canonical = Object.assign(
        (file: string) =>
          Effect.sync(() => {
            calls.push(file);
            return file;
          }),
        { fileSystem: fs },
      );
      const selection = assertNativeMutationWithin(target, target, "content").pipe(
        Effect.provideService(CanonicalNativePath, canonical),
      );
      expect((yield* selection).kind).toBe("directory");
      expect(calls).toEqual([target]);
      yield* fs.remove(target);
      yield* fs.writeFileString(target, "replacement");
      expect((yield* selection).kind).toBe("file");
      expect(calls).toEqual([target, target]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
it.effect(
  "a native descendant proves its ordinary root spelling once and a redirected parent loses that authority",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem,
        path = yield* Path.Path;
      const temp = yield* fs
        .makeTempDirectoryScoped()
        .pipe(Effect.flatMap((file) => fs.realPath(file)));
      const root = path.join(temp, "root"),
        foreign = path.join(temp, "other");
      const folder = path.join(root, "agent"),
        target = path.join(folder, "config");
      yield* fs.makeDirectory(folder, { recursive: true });
      yield* fs.makeDirectory(foreign);
      yield* fs.writeFileString(target, "local");
      yield* fs.writeFileString(path.join(foreign, "config"), "independent");
      const calls: string[] = [];
      const canonical = Object.assign(
        (entry: string) =>
          Effect.tryPromise({
            try: () => {
              calls.push(entry);
              return realpath(entry);
            },
            catch: (cause) =>
              new NativeLocationError({ target: entry, reason: "unreadable", cause }),
          }),
        { fileSystem: fs },
      );
      const admit = (file: string) =>
        assertNativeMutationWithin(root, file, "content").pipe(
          Effect.provideService(CanonicalNativePath, canonical),
        );
      expect((yield* admit(target)).referentPath).toBe(target);
      expect(calls).toEqual([target]);
      calls.length = 0;
      const missing = path.join(folder, "missing");
      expect((yield* admit(missing)).kind).toBe("absent");
      expect(calls).toEqual([folder]);
      yield* fs.remove(folder, { recursive: true });
      yield* fs.symlink(foreign, folder);
      const denied = yield* admit(target).pipe(Effect.flip);
      expect(denied.reason).toBe("escape");
      expect(calls).toContain(root);
      expect(yield* fs.readFileString(path.join(foreign, "config"))).toBe("independent");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect("observes a retargeted root alias when an admission runs again", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const temporary = yield* fs.makeTempDirectoryScoped();
    const sandbox = yield* resolveNativeReferent(temporary);
    const first = path.join(sandbox, "first");
    const second = path.join(sandbox, "second");
    const alias = path.join(sandbox, "root");
    const target = path.join(first, "native", "config.json");
    yield* fs.makeDirectory(path.dirname(target), { recursive: true });
    yield* fs.makeDirectory(second);
    yield* fs.symlink(first, alias);
    const admission = assertNativeMutationWithin(alias, target, "entry", `${alias}${path.sep}.`);
    expect((yield* admission).entryPath).toBe(target);

    yield* fs.remove(alias);
    yield* fs.symlink(second, alias);
    // Re-executing the same Effect must observe the new root and refuse the old target.
    const after = yield* admission.pipe(Effect.result);
    expect(after._tag).toBe("Failure");
    if (after._tag === "Failure") expect(after.failure.reason).toBe("escape");
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

describe("strict existing spelling", () => {
  it.effect("spells existing and symlinked directories as their referent", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const referent = path.join(root, "referent");
      const link = path.join(root, "link");
      yield* fs.makeDirectory(referent);
      yield* fs.symlink(referent, link);
      for (const selected of [referent, link])
        expect(yield* resolveExistingNativeSpelling(selected)).toBe(referent);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
