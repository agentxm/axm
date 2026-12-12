/**
 * One owner of atomic single-file replacement: write a uniquely named temp file in
 * the target's directory, then rename it over the target.
 *
 * The temp file lives next to the target so the rename stays on one
 * filesystem (and therefore atomic), and is removed on any failure or
 * interruption that leaves it unrenamed. Temp names follow
 * `<target>.tmp.<unique>`. That prefix is a cross-package protocol: sweepers in
 * other packages rely on it to clean stale temps.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Scope from "effect/Scope";
import * as Option from "effect/Option";
import type * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import * as Ref from "effect/Ref";

/**
 * Step at which an atomic write failed. `check-target` and `read-target` can
 * only occur with `skipIfUnchanged: "fail-on-read-error"`.
 *
 * @experimental This API is unstable and may change without notice.
 */
type AtomicWriteStep = "check-target" | "read-target" | "write-temp" | "rename";

/**
 * Failure passed to `mapError` so each call site keeps its own error shape.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface AtomicWriteFailure {
  readonly step: AtomicWriteStep;
  readonly targetPath: string;
  readonly tempPath: string;
  readonly cause: PlatformError;
}

/**
 * Content-equality short-circuit mode: `fail-on-read-error` surfaces
 * check/read failures via `mapError`; `ignore-read-errors` treats an
 * unreadable target as changed and proceeds to write.
 *
 * @experimental This API is unstable and may change without notice.
 */
type SkipIfUnchanged = "fail-on-read-error" | "ignore-read-errors";

/** Identity selected before publication, paired with the bytes the owner wrote. */
export interface FilePublication {
  readonly info: FileSystem.File.Info;
  readonly content: string | Uint8Array;
}

/** Options shared by every `writeFileAtomic` content-ownership mode. */
interface WriteFileAtomicCommonOptions<E> {
  readonly targetPath: string;
  /** Permissions applied when creating the temporary file. */
  readonly mode?: number;
  /**
   * Stage at this path, in the target's directory, instead of a generated
   * `<target>.tmp.<unique>` sibling. Only for callers whose own crash recovery
   * names the stage; `sweepStaleAtomicWriteTemps` cannot find it.
   */
  readonly tempPath?: string;
  /** Best-effort remove of the target before rename (Windows cannot always rename over an existing file). */
  readonly removeTargetBeforeRename?: boolean;
  readonly mapError: (failure: AtomicWriteFailure) => E;
}

/**
 * Default mode: the writer takes its own snapshot of byte content before any
 * step, so the comparison, the write and the publication witness observe one
 * value whatever the caller later does with its buffer.
 */
interface CopiedContentOptions<E, PublicationError, R> extends WriteFileAtomicCommonOptions<E> {
  readonly content: string | Uint8Array;
  readonly contentOwnership?: "copied";
  /** When set, leave the target untouched if it already has this content. */
  readonly skipIfUnchanged?: SkipIfUnchanged;
  /** Runs after rename, using the staged identity. Rename and recording are interruption-masked. */
  readonly onPublished?: (publication: FilePublication) => Effect.Effect<void, PublicationError, R>;
}

/**
 * The caller lends a buffer it owns exclusively, and the writer stages it
 * without copying. The caller guarantees that nothing mutates `content` until
 * the call completes. The writer never mutates, detaches, transfers or retains
 * it, and completes only after the write and the rename settle. A content
 * comparison or a publication witness needs the writer's own snapshot, so
 * neither is available in this mode.
 */
interface TransferredContentOptions<E> extends WriteFileAtomicCommonOptions<E> {
  readonly content: Uint8Array;
  readonly contentOwnership: "transferred";
  readonly skipIfUnchanged?: never;
  readonly onPublished?: never;
}

/**
 * Options for `writeFileAtomic`.
 *
 * @experimental This API is unstable and may change without notice.
 */
type WriteFileAtomicOptions<E, PublicationError = never, R = never> =
  CopiedContentOptions<E, PublicationError, R> | TransferredContentOptions<E>;

const atomicWriteTempPrefix = (targetPath: string): string => `${targetPath}.tmp.`;

/** Remove only stale temp siblings belonging to one atomic-write target. */
export const sweepStaleAtomicWriteTemps = (
  fs: FileSystem.FileSystem,
  targetPath: string,
): Effect.Effect<void, never, Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const parent = path.dirname(targetPath);
    const filenamePrefix = atomicWriteTempPrefix(path.basename(targetPath));
    const entries = yield* fs.readDirectory(parent).pipe(Effect.orElseSucceed(() => []));
    yield* Effect.forEach(
      entries.filter((entry) => entry.startsWith(filenamePrefix)),
      (entry) => fs.remove(path.join(parent, entry), { force: true }).pipe(Effect.ignore),
      { discard: true },
    );
  });

// A compact per-write identity across processes and fibers, without shared state.
const makeTempPath = (targetPath: string): string =>
  `${atomicWriteTempPrefix(targetPath)}${Base64Url.encode(globalThis.crypto.getRandomValues(new Uint8Array(12)))}`;

const bytesEqual = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

const targetHasContent = (
  fs: FileSystem.FileSystem,
  targetPath: string,
  content: string | Uint8Array,
): Effect.Effect<boolean, PlatformError> =>
  typeof content === "string"
    ? Effect.map(fs.readFileString(targetPath), (current) => current === content)
    : Effect.map(fs.readFile(targetPath), (current) => bytesEqual(current, content));

/**
 * Atomically replace `targetPath` with `content` via a same-directory temp
 * file and rename. Failures at each step are mapped by the caller, so error
 * codes, details, and suggestions stay call-site specific.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const writeFileAtomic = <E, PublicationError = never, R = never>(
  fs: FileSystem.FileSystem,
  options: WriteFileAtomicOptions<E, PublicationError, R>,
): Effect.Effect<"written" | "skipped", E | PublicationError, R> =>
  Effect.gen(function* () {
    const { mapError, targetPath } = options;
    const content =
      typeof options.content === "string" || options.contentOwnership === "transferred"
        ? options.content
        : Uint8Array.from(options.content);
    const tempPath = options.tempPath ?? makeTempPath(targetPath);
    const fail =
      (step: AtomicWriteStep) =>
      (cause: PlatformError): E =>
        mapError({ step, targetPath, tempPath, cause });

    if (options.skipIfUnchanged === "fail-on-read-error") {
      const exists = yield* fs.exists(targetPath).pipe(Effect.mapError(fail("check-target")));
      if (exists) {
        const unchanged = yield* targetHasContent(fs, targetPath, content).pipe(
          Effect.mapError(fail("read-target")),
        );
        if (unchanged) return "skipped" as const;
      }
    } else if (options.skipIfUnchanged === "ignore-read-errors") {
      const unchanged = yield* targetHasContent(fs, targetPath, content).pipe(Effect.option);
      if (Option.isSome(unchanged) && unchanged.value) return "skipped" as const;
    }

    // Set once the rename consumed the temp, so cleanup runs only while it can still exist.
    const renamed = yield* Ref.make(false);
    yield* Effect.gen(function* () {
      yield* (
        typeof content === "string"
          ? fs.writeFileString(tempPath, content, { mode: options.mode })
          : fs.writeFile(tempPath, content, { mode: options.mode })
      ).pipe(Effect.mapError(fail("write-temp")));
      // Only the staged handle belongs to this scope. The publication callback
      // can allocate resources that must live until the caller exits.
      yield* Effect.scopedWith((handles) =>
        Effect.gen(function* () {
          const file =
            process.platform === "win32" && options.onPublished !== undefined
              ? yield* fs
                  .open(tempPath, { flag: "r" })
                  .pipe(Scope.provide(handles), Effect.mapError(fail("write-temp")))
              : undefined;
          const info =
            options.onPublished === undefined
              ? undefined
              : yield* (file === undefined ? fs.stat(tempPath) : file.stat).pipe(
                  Effect.mapError(fail("write-temp")),
                );
          yield* Effect.gen(function* () {
            if (options.removeTargetBeforeRename === true) {
              // A filesystem can remove an empty directory without recursive mode.
              // Keep replacement limited to file entries and leave directories intact.
              const target = yield* fs.lstat(targetPath).pipe(Effect.option);
              if (Option.isSome(target) && target.value.type !== "Directory") {
                yield* fs.remove(targetPath).pipe(Effect.ignore);
              }
            }
            yield* fs.rename(tempPath, targetPath).pipe(Effect.mapError(fail("rename")));
            yield* Ref.set(renamed, true);
            if (info !== undefined && options.onPublished !== undefined) {
              // Windows can tunnel the destination's former creation time onto a
              // renamed file. Refresh only that timestamp through the retained
              // staged handle; a target-path stat could adopt a foreign replacement.
              // https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/fltkernel/nf-fltkernel-fltgettunneledname
              const published =
                file === undefined
                  ? info
                  : {
                      ...info,
                      birthtime: (yield* file.stat.pipe(Effect.mapError(fail("rename")))).birthtime,
                    };
              yield* options.onPublished({ info: published, content });
            }
          }).pipe(
            Effect.withSpan("axm.publish.file", {
              attributes: { "axm.publication.method": "replace", "axm.work.count": 1 },
            }),
            Effect.uninterruptible,
          );
        }),
      );
    }).pipe(
      Effect.ensuring(
        Effect.flatMap(Ref.get(renamed), (consumed) =>
          consumed ? Effect.void : fs.remove(tempPath, { force: true }).pipe(Effect.ignore),
        ),
      ),
    );
    return "written" as const;
  });

/**
 * Update an existing file without replacing its entry identity. Native insertion
 * receipts bind that identity. New files use a staged identity captured before
 * rename; neither branch treats a post-write stat as publication authority.
 */
export const writeFilePreservingIdentity = <E, PublicationError, R>(
  fs: FileSystem.FileSystem,
  options: {
    readonly targetPath: string;
    readonly content: string | Uint8Array;
    readonly mapError: (cause: PlatformError) => E;
    readonly onPublished: (
      publication: FilePublication,
    ) => Effect.Effect<void, PublicationError, R>;
  },
): Effect.Effect<void, E | PublicationError, R> =>
  Effect.gen(function* () {
    const info = yield* fs.stat(options.targetPath).pipe(
      Effect.map(Option.some),
      Effect.catch((cause) =>
        cause.reason._tag === "NotFound"
          ? Effect.succeedNone
          : Effect.fail(options.mapError(cause)),
      ),
    );
    if (Option.isNone(info)) {
      yield* writeFileAtomic(fs, {
        ...options,
        mapError: (failure) => options.mapError(failure.cause),
      });
      return;
    }
    const content =
      typeof options.content === "string" ? options.content : Uint8Array.from(options.content);
    yield* Effect.gen(function* () {
      yield* (
        typeof content === "string"
          ? fs.writeFileString(options.targetPath, content)
          : fs.writeFile(options.targetPath, content)
      ).pipe(Effect.mapError(options.mapError));
      yield* options.onPublished({ info: info.value, content });
    }).pipe(
      Effect.withSpan("axm.publish.file", {
        attributes: { "axm.publication.method": "in-place", "axm.work.count": 1 },
      }),
    );
  }).pipe(Effect.uninterruptible);
