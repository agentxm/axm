import {
  annotateWork,
  withWork,
  type WorkAttributes,
} from "@agentxm/host-primitives/work-observation";
/** Read sharing for a single stable phase. Never retain this context across writes. */
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import type { WorkspaceReadPhaseEnd } from "./read-phase.js";
import {
  CurrentContentRequest,
  makeVerifiedFileReader,
  verifiedFrameSource,
  makeContentEvidence,
  type ContentEvidence,
} from "./verified-file-reads.js";
import { readRequestedTransactionFile } from "./transaction-file-reads.js";
import { makeReadCellTable } from "../../operations/index.js";
import * as FileSystem from "effect/FileSystem";
import * as Sink from "effect/Sink";
import type * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import {
  CanonicalNativePath,
  selectedRootSpelling,
  delegateCanonicalNativePath,
} from "../../locations/index.js";

interface ObservationLifetime {
  readonly selectedRoot?: { readonly directory: string; readonly path: Path.Path };
  readonly isActive?: () => boolean;
  readonly invalidate?: () => void;
  readonly endedBy?: () => WorkspaceReadPhaseEnd | undefined;
  readonly onRetire?: (release: () => void) => void;
  readonly cachePhysicalReads?: boolean;
  readonly retireProviders?: Effect.Effect<void>;
  readonly successor?: () => FileSystem.FileSystem | undefined;
  readonly initializedRootEntry?: FileSystem.FileSystem["lstat"];
  readonly directoryNames?: FileSystem.FileSystem["readDirectory"];
  readonly content?: ContentEvidence;
}

export const makeObservationReadView = (
  fs: FileSystem.FileSystem,
  canonical: Context.Service.Shape<typeof CanonicalNativePath>,
  {
    isActive = () => true,
    invalidate = () => undefined,
    endedBy = () => undefined,
    onRetire,
    cachePhysicalReads = true,
    retireProviders = Effect.void,
    successor = () => undefined,
    selectedRoot,
    directoryNames,
    initializedRootEntry,
    content = makeContentEvidence(),
  }: ObservationLifetime = {},
) => {
  let valid = true;
  const retirements: Array<() => void> = [];
  if (directoryNames) {
    const release = () => {
      directoryNames = undefined;
      initializedRootEntry = undefined;
    };
    retirements.push(release);
  }

  const retire = () => {
    valid = false;
    for (const release of retirements.splice(0)) release();
  };
  onRetire?.(retire);
  const invalidateMutation = Effect.suspend(() => {
    const first = valid || successor() !== undefined;
    retire();
    invalidate();
    return first
      ? retireProviders.pipe((effect) =>
          withWork("axm.observation.invalidate", effect, {
            attributes: { "axm.invalidation.reason": "mutation", "axm.work.count": 1 },
          }),
        )
      : Effect.void;
  });
  const mutation =
    <Args extends ReadonlyArray<unknown>, A, E, R>(
      write: (...args: Args) => Effect.Effect<A, E, R>,
    ) =>
    (...args: Args) =>
      invalidateMutation.pipe(Effect.andThen(Effect.suspend(() => write(...args))));
  const share = <Args extends ReadonlyArray<unknown>, A, E>(
    operation: NonNullable<WorkAttributes["axm.observation.operation"]>,
    read: (...args: Args) => Effect.Effect<A, E>,
    next?: (port: FileSystem.FileSystem, ...args: Args) => Effect.Effect<A, E>,
    cells = makeReadCellTable<A, E>(),
  ) => {
    if (!cachePhysicalReads) return read;
    retirements.push(cells.clear);
    return (...args: Args) =>
      Effect.gen(function* () {
        // Prepared closures can outlive preparation. They may retain this port,
        // but never its observations after the owning phase has returned.
        if (!valid || !isActive()) {
          yield* annotateWork({
            "axm.cache.outcome": "bypass",
            "axm.invalidation.reason": endedBy() ?? (!valid ? "mutation" : "phase-exit"),
            "axm.work.executed": 1,
            "axm.work.reused-count": 0,
          });
          return yield* next ? next(successor() ?? fs, ...args) : read(...args);
        }
        // Preserve spelling: resolving .. can change traversal through a symlink.
        return yield* cells.read(JSON.stringify(args), read(...args));
      }).pipe((effect) =>
        withWork("axm.observation.reuse", effect, {
          attributes: { "axm.observation.operation": operation, "axm.work.requested": 1 },
        }),
      );
  };
  const admittedVersions = new WeakMap<Uint8Array, object>();
  const ordinaryRead = share(
    "read-file",
    (file: string) => readRequestedTransactionFile(file, fs, admittedVersions),
    (port, file) => port.readFile(file),
  );
  const stat = share("stat", fs.stat, (port, ...args) => port.stat(...args));
  const realPath = share("real-path", fs.realPath, (port, ...args) => port.realPath(...args));
  const verifiedRead = makeVerifiedFileReader(
    fs,
    { stat, realPath, readFile: ordinaryRead },
    () => cachePhysicalReads && valid && isActive(),
    (clear) => {
      retirements.push(clear);
    },
    content,
  );
  const readFile = (file: string) =>
    Effect.flatMap(
      CurrentContentRequest,
      (request) => successor()?.readFile(file) ?? verifiedRead(file, request),
    );
  const entries = makeReadCellTable<ReadonlyArray<FileSystem.DirectoryEntry>, PlatformError>();
  const readDirectoryEntries = share(
    "read-directory-entries",
    fs.readDirectoryEntries,
    (port, file) => port.readDirectoryEntries(file),
    entries,
  );
  const readDirectory = share(
    "read-directory",
    (target: string, recursive: boolean) => {
      if (recursive || !cachePhysicalReads) return fs.readDirectory(target, { recursive });
      const names = () => (directoryNames ?? fs.readDirectory)(target);
      // A complete direct entry listing answers a request for names. A failed
      // typed listing can still leave a names-only port readable.
      const typed = entries.existing(JSON.stringify([target]));
      return typed === undefined
        ? names()
        : typed.pipe(
            Effect.map((listed) => listed.map((entry) => entry.name)),
            Effect.catch(names),
          );
    },
    (port, target, recursive) => port.readDirectory(target, { recursive }),
  );
  // Rebuild derived operations over the captured primitives. Forwarding fs.glob
  // or fs.readFileString would retain the original, uncaptured filesystem.
  const io = FileSystem.make({
    ...fs,
    access: share("access", fs.access, (port, ...args) => port.access(...args)),
    stat,
    lstat: share(
      "lstat",
      (file: string) => (initializedRootEntry ?? fs.lstat)(file),
      (port, ...args) => port.lstat(...args),
    ),
    realPath,
    readLink: share("read-link", fs.readLink, (port, ...args) => port.readLink(...args)),
    readFile,
    readDirectory: (target, options) => readDirectory(target, options?.recursive === true),
    readDirectoryEntries,
  });
  const decode = share("decode-text", io.readFileString, (port, ...args) =>
    port.readFileString(...args),
  );
  const readFileString: FileSystem.FileSystem["readFileString"] = (file, encoding) =>
    Effect.flatMap(CurrentContentRequest, (request) =>
      request === undefined ? decode(file, encoding) : io.readFileString(file, encoding),
    );
  const captured: FileSystem.FileSystem = {
    ...fs,
    copy: mutation(fs.copy),
    copyFile: mutation(fs.copyFile),
    chmod: mutation(fs.chmod),
    chown: mutation(fs.chown),
    link: mutation(fs.link),
    makeDirectory: mutation(fs.makeDirectory),
    makeTempDirectory: mutation(fs.makeTempDirectory),
    makeTempDirectoryScoped: mutation(fs.makeTempDirectoryScoped),
    makeTempFile: mutation(fs.makeTempFile),
    makeTempFileScoped: mutation(fs.makeTempFileScoped),
    remove: mutation(fs.remove),
    rename: mutation(fs.rename),
    symlink: mutation(fs.symlink),
    truncate: mutation(fs.truncate),
    utimes: mutation(fs.utimes),
    writeFile: mutation(fs.writeFile),
    writeFileString: mutation(fs.writeFileString),
    open: (target, options) =>
      options?.flag === undefined || options.flag === "r"
        ? fs.open(target, options)
        : mutation(fs.open)(target, options),
    sink: (target, options) =>
      Sink.unwrap(invalidateMutation.pipe(Effect.map(() => fs.sink(target, options)))),
    access: io.access,
    exists: io.exists,
    stat: io.stat,
    lstat: io.lstat,
    realPath: io.realPath,
    readLink: io.readLink,
    glob: io.glob,
    // Cached mutable buffers and arrays never escape to a consumer.
    readFile: (target) => readFile(target).pipe(Effect.map((bytes) => Uint8Array.from(bytes))),
    readFileString: (target, encoding) => readFileString(target, encoding ?? "utf8"),
    readDirectory: (target, options) =>
      io.readDirectory(target, options).pipe(Effect.map((entries) => [...entries])),
    readDirectoryEntries: (target) =>
      readDirectoryEntries(target).pipe(
        Effect.map((entries) => entries.map((entry) => ({ ...entry }))),
      ),
  };
  const selectedCanonical = selectedRootSpelling(
    delegateCanonicalNativePath(
      canonical,
      fs,
      captured,
      canonical && share("canonical-path", canonical),
    ),
    captured,
    selectedRoot,
    () => valid && cachePhysicalReads && isActive(),
  );
  return Context.make(FileSystem.FileSystem, captured).pipe(
    Context.add(CanonicalNativePath, selectedCanonical),
    Context.merge(
      verifiedFrameSource(captured, content, admittedVersions, (file, request) =>
        valid && isActive() ? verifiedRead(file, request) : captured.readFile(file),
      ),
    ),
  );
};
