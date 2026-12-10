import { withWork } from "@agentxm/host-primitives/work-observation";
// Host adapter: Effect's realPath retains caller spelling. These OS interfaces
// return the spelling of resolved directory entries without enumerating ancestors.
import { constants } from "node:fs";
import { access, open, readlink, realpath, rmdir, stat, unlink } from "node:fs/promises";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import { ReadableFileVersions } from "./file-versions.js";
import * as Result from "effect/Result";
import * as PlatformError from "effect/PlatformError";
import { CanonicalNativePath, NativeLocationError } from "./native-address.js";
import { NativeEntryRemoval } from "./native-entry-removal.js";

/** Some filesystems have coarse change clocks or no usable inode. Their readers
 * keep their normal byte-read path. Admission and publication always have their
 * own material witnesses regardless of a metadata match. */
const nativeVersion = (
  file: string,
  kind: "readable-file" | "readable-directory" | "directory-entries",
) =>
  Effect.gen(function* () {
    const info = yield* Effect.tryPromise({
      try: () => stat(file, { bigint: true }),
      catch: (cause) => cause,
    });
    if (
      (kind === "readable-file" ? !info.isFile() : !info.isDirectory()) ||
      info.ino === 0n ||
      info.ctimeNs % 1_000_000n === 0n
    )
      return undefined;
    if (kind !== "directory-entries")
      yield* Effect.tryPromise({
        try: () =>
          access(
            file,
            kind === "readable-directory" ? constants.R_OK | constants.X_OK : constants.R_OK,
          ),
        catch: (cause) => cause,
      });
    const version = [
      info.dev,
      info.ino,
      info.mode,
      info.uid,
      info.gid,
      info.size,
      info.ctimeNs,
      info.mtimeNs,
      info.birthtimeNs,
    ].join("/");
    return { version, info };
  }).pipe(
    Effect.catch((cause) =>
      typeof cause === "object" && cause !== null && "code" in cause && cause.code === "ENOENT"
        ? Effect.fail(
            PlatformError.systemError({
              _tag: "NotFound",
              module: "FileSystem",
              method: "stat",
              pathOrDescriptor: file,
              cause,
            }),
          )
        : Effect.succeed(undefined),
    ),
  );

const readableVersion = (file: string, kind: "readable-file" | "readable-directory") =>
  Effect.map(nativeVersion(file, kind), (result) => result?.version);

export const ReadableFileVersionsLive = Layer.effect(
  ReadableFileVersions,
  Effect.map(FileSystem.FileSystem, (fileSystem) => ({
    fileSystem,
    version: (file: string) =>
      readableVersion(file, "readable-file").pipe(Effect.catch(() => Effect.succeed(undefined))),
    versionOrMissing: (file: string) => readableVersion(file, "readable-file"),
    directoryEntryVersion: (directory: string) =>
      Effect.map(nativeVersion(directory, "directory-entries"), (observed) => {
        if (!observed) return undefined;
        const { info, version } = observed;
        return {
          version,
          referent: {
            type: "Directory" as const,
            device: info.dev.toString(),
            inode: info.ino.toString(),
            mode: Number(info.mode),
            birthtime: info.birthtime.getTime(),
          },
        };
      }),
    directoryVersion: (directory: string) =>
      readableVersion(directory, "readable-directory").pipe(
        Effect.catch(() => Effect.succeed(undefined)),
      ),
  })),
);

const removalFailure = (method: string, target: string, cause: unknown) => {
  const code =
    typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
  const reason =
    code === "ENOENT"
      ? "NotFound"
      : code === "EACCES" || code === "EPERM"
        ? "PermissionDenied"
        : code === "EBUSY"
          ? "Busy"
          : code === "EISDIR" || code === "ENOTDIR" || code === "ELOOP"
            ? "BadResource"
            : "Unknown";
  return PlatformError.systemError({
    _tag: reason,
    module: "NativeEntryRemoval",
    method,
    pathOrDescriptor: target,
    cause,
  });
};

// These syscalls have no cancellation hook. Observe their completion before
// delivering interruption; each caller owns its surrounding mutation journal.
// Do not replace unlink with rm: Windows rm recovery can visit the referent.
export const NativeEntryRemovalLive = Layer.succeed(NativeEntryRemoval, {
  unlink: (target) =>
    Effect.uninterruptible(
      Effect.tryPromise({
        try: () => unlink(target),
        catch: (cause) => removalFailure("unlink", target, cause),
      }),
    ).pipe((effect) =>
      withWork("axm.native.unlink", effect, { attributes: { "axm.work.executed": 1 } }),
    ),
  removeEmptyDirectory: (target) =>
    Effect.uninterruptible(
      Effect.tryPromise({
        try: () => rmdir(target),
        catch: (cause) => removalFailure("removeEmptyDirectory", target, cause),
      }),
    ).pipe((effect) =>
      withWork("axm.native.remove-directory", effect, { attributes: { "axm.work.executed": 1 } }),
    ),
});

// Node omits O_PATH from fs.constants. Linux's x64/arm64 UAPI defines 010000000:
// https://github.com/torvalds/linux/blob/v6.12/include/uapi/asm-generic/fcntl.h
// O_PATH follows links without reading the file or blocking on a FIFO/device.
const LINUX_O_PATH = 0o10000000;
const linuxCanonicalPath = (target: string) => {
  const failure = (cause: unknown) =>
    new NativeLocationError({ target, reason: "unreadable", cause });
  return Effect.acquireUseRelease(
    Effect.tryPromise({ try: () => open(target, LINUX_O_PATH), catch: failure }),
    (handle) =>
      Effect.gen(function* () {
        // proc_pid_fd(5) exposes the VFS dentry path, including casefolded names.
        const resolved = yield* Effect.tryPromise({
          try: () => readlink(`/proc/self/fd/${handle.fd}`),
          catch: failure,
        }).pipe(Effect.result);
        if (Result.isFailure(resolved)) {
          const cause = resolved.failure.cause;
          // Restricted/chrooted Linux can lack procfs. No spelling was observed;
          // resolution then uses the selected filesystem's listing walk.
          if (
            typeof cause === "object" &&
            cause !== null &&
            "code" in cause &&
            (cause.code === "ENOENT" ||
              cause.code === "ENOTDIR" ||
              cause.code === "EACCES" ||
              cause.code === "EPERM" ||
              cause.code === "ENOSYS")
          )
            return undefined;
          return yield* resolved.failure;
        }
        const canonical = resolved.success;
        const opened = yield* Effect.tryPromise({
          try: () => handle.stat({ bigint: true }),
          catch: failure,
        });
        const named = yield* Effect.tryPromise({
          try: () => stat(canonical, { bigint: true }),
          catch: failure,
        });
        // Refuse a removed/replaced path (including procfs's deleted-path annotation).
        if (
          opened.dev !== named.dev ||
          opened.ino !== named.ino ||
          opened.mode !== named.mode ||
          opened.birthtimeNs !== named.birthtimeNs
        )
          return yield* failure("canonical-path-changed");
        return canonical;
      }),
    (handle) => Effect.tryPromise({ try: () => handle.close(), catch: failure }),
  ).pipe((effect) =>
    withWork("axm.native.canonical-path", effect, { attributes: { "axm.work.executed": 1 } }),
  );
};

const hostCanonicalPath =
  process.platform === "darwin"
    ? (target: string) =>
        Effect.tryPromise({
          try: () => realpath(target),
          catch: (cause) => new NativeLocationError({ target, reason: "unreadable", cause }),
        }).pipe((effect) =>
          withWork("axm.native.canonical-path", effect, { attributes: { "axm.work.executed": 1 } }),
        )
    : process.platform === "linux"
      ? linuxCanonicalPath
      : undefined;
export const CanonicalNativePathLive = Layer.effect(
  CanonicalNativePath,
  Effect.map(FileSystem.FileSystem, (fileSystem) =>
    hostCanonicalPath === undefined
      ? undefined
      : Object.assign((target: string) => hostCanonicalPath(target), {
          fileSystem,
          spellsAncestors: true as const,
          spellsDirectDirectoryLinks: true as const,
        }),
  ),
);

export { NativeRootCaptureTiming } from "./native-authority-roots.js";
