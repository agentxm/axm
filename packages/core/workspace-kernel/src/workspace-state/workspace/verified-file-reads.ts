import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import type { PlatformError } from "effect/PlatformError";
import { ReadableFileVersions } from "../../locations/index.js";
import { publishedFrameTable } from "./transaction-file-reads.js";
import { makeReadCellTable, observationInputIdentity } from "../../operations/index.js";

export type ContentReadPolicy = "capture" | "revalidate";

interface ContentRequest {
  readonly phase: object | undefined;
  readonly policy: ContentReadPolicy;
  readonly changed: Set<string>;
}
export const CurrentContentRequest = Context.Reference<ContentRequest | undefined>(
  "@agentxm/workspace-kernel/workspace-state/CurrentContentRequest",
  { defaultValue: () => undefined },
);

/** List the paths that changed during this content request. Outside a request the list is empty. */
export const changedWorkspaceContent = Effect.map(CurrentContentRequest, (request) => [
  ...(request?.changed ?? []),
]);

export const withContentRequest = <A, E, R>(
  phase: object | undefined,
  policy: ContentReadPolicy,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const parent = yield* CurrentContentRequest;
    const compatible = parent?.phase === phase ? parent : undefined;
    const changed = compatible?.changed ?? new Set<string>();
    return yield* Effect.provideService(body, CurrentContentRequest, {
      phase,
      changed,
      policy: compatible?.policy === "revalidate" ? compatible.policy : policy,
    });
  });

const identity = (info: FileSystem.File.Info) =>
  JSON.stringify([
    info.type,
    String(info.dev),
    Option.getOrUndefined(Option.map(info.ino, String)),
    String(info.size),
    info.mode,
    Option.getOrUndefined(Option.map(info.mtime, (x) => x.getTime())),
    Option.getOrUndefined(Option.map(info.birthtime, (x) => x.getTime())),
  ]);

interface FileCapture {
  readonly bytes: Uint8Array;
  readonly moved: boolean;
}

interface FileVersion {
  readonly stamp: string;
  readonly bytes?: Uint8Array;
  readonly segment?: object;
}

export interface ContentEvidence {
  readonly aliases: Map<string, string>;
  readonly versions: Map<string, FileVersion>;
  readonly treeFrames: Map<string, { readonly key: string; readonly digest: string }>;
  readonly transfer: () => ContentEvidence;
  readonly clear: () => void;
}

interface FramingFile {
  readonly bytes: Uint8Array;
  readonly version: number | undefined;
}

const VerifiedFrameFiles = Context.Reference<
  | {
      readonly fileSystem: FileSystem.FileSystem;
      readonly treeFrames: ContentEvidence["treeFrames"];
      readonly read: (
        file: string,
        request: ContentRequest | undefined,
      ) => Effect.Effect<FramingFile, PlatformError>;
    }
  | undefined
>("@agentxm/workspace-kernel/workspace-state/VerifiedFrameFiles", {
  defaultValue: () => undefined,
});

/** Only trusted framing consumes the observed bytes directly. Public readers receive copies. */
export const verifiedFrameSource = (
  fileSystem: FileSystem.FileSystem,
  evidence: ContentEvidence,
  admittedVersions: WeakMap<Uint8Array, object>,
  read: (
    file: string,
    request: ContentRequest | undefined,
  ) => Effect.Effect<Uint8Array, PlatformError>,
) =>
  Context.make(VerifiedFrameFiles, {
    fileSystem,
    get treeFrames() {
      return evidence.treeFrames;
    },
    read: (file, request) =>
      read(file, request).pipe(
        Effect.map((bytes) => {
          if (request === undefined)
            return { bytes, version: observationInputIdentity(admittedVersions.get(bytes)) };
          const physical = evidence.aliases.get(file);
          const entry = physical === undefined ? undefined : evidence.versions.get(physical);
          return {
            bytes,
            version:
              entry?.bytes === bytes && !request.changed.has(file)
                ? observationInputIdentity(entry)
                : undefined,
          };
        }),
      ),
  });

/** An explicit content confirmation authorizes a frame from freshly selected immutable file versions. */
export const selectedFrameReader = (root: string) =>
  Effect.gen(function* () {
    const request = yield* CurrentContentRequest;
    const selected = yield* VerifiedFrameFiles;
    if (selected === undefined || selected.fileSystem !== (yield* FileSystem.FileSystem))
      return undefined;
    const frames =
      request === undefined
        ? yield* publishedFrameTable(root, selected.fileSystem)
        : selected.treeFrames;
    if (!frames) return undefined;
    return {
      treeFrames: frames,
      read: (file: string) => selected.read(file, request),
    };
  });

/** Transfer observed identities and completed bytes in constant time. In-flight effects stay behind. */
export const makeContentEvidence = (
  aliases = new Map<string, string>(),
  versions = new Map<string, FileVersion>(),
  treeFrames: ContentEvidence["treeFrames"] = new Map(),
): ContentEvidence => ({
  get aliases() {
    return aliases;
  },
  get versions() {
    return versions;
  },
  get treeFrames() {
    return treeFrames;
  },
  transfer() {
    const next = makeContentEvidence(aliases, versions, treeFrames);
    aliases = new Map();
    versions = new Map();
    treeFrames = new Map();
    return next;
  },
  clear() {
    aliases.clear();
    versions.clear();
    treeFrames.clear();
  },
});

/** Resolve aliases and capture bytes only when a consumer asks to establish content identity. */
export const makeVerifiedFileReader = (
  fs: FileSystem.FileSystem,
  stable: Pick<FileSystem.FileSystem, "realPath" | "stat" | "readFile">,
  reusable: () => boolean,
  onRetire: (clear: () => void) => void,
  evidence: ContentEvidence,
) => {
  const { aliases, versions } = evidence;
  const segment = {};
  const versionAt = (physical: string, port: Pick<FileSystem.FileSystem, "stat">) =>
    Effect.gen(function* () {
      const witness = yield* ReadableFileVersions;
      const stamp = witness?.fileSystem === fs ? yield* witness.version(physical) : undefined;
      return stamp === undefined
        ? { stamp: identity(yield* port.stat(physical)), strong: false }
        : { stamp, strong: true };
    });
  const identities = makeReadCellTable<{ stamp: string; strong: boolean }, PlatformError>();
  const contents = makeReadCellTable<FileCapture, PlatformError>();
  onRetire(() => {
    evidence.clear();
    contents.clear();
    identities.clear();
  });
  const capture = (physical: string, stamp: string, strong = false) => {
    const prior = reusable() ? versions.get(physical) : undefined;
    if (
      prior?.stamp === stamp &&
      prior.bytes !== undefined &&
      (strong || prior.segment === segment)
    )
      return Effect.succeed({ bytes: prior.bytes, moved: false });
    const load = Effect.gen(function* () {
      const bytes = yield* fs.readFile(physical);
      const moved =
        (yield* versionAt(physical, fs).pipe(Effect.withSpan("axm.content.version-after-read")))
          .stamp !== stamp;
      const changed =
        prior?.stamp === stamp &&
        prior.bytes !== undefined &&
        prior.segment !== segment &&
        (prior.bytes.length !== bytes.length ||
          prior.bytes.some((byte, index) => byte !== bytes[index]));
      if (!moved && reusable() && versions.get(physical)?.stamp === stamp)
        versions.set(physical, { stamp, bytes, segment });
      return { bytes, moved: moved || changed };
    });
    return reusable() ? contents.read(JSON.stringify([physical, stamp]), load) : load;
  };
  return (file: string, request: ContentRequest | undefined) =>
    Effect.gen(function* () {
      const previous = reusable() ? aliases.get(file) : undefined;
      if (request === undefined) {
        // An established identity serves a less demanding byte reader too.
        const physical = previous ?? file;
        const stamp = reusable() ? versions.get(physical)?.stamp : undefined;
        if (stamp === undefined) return yield* stable.readFile(file);
        return yield* capture(physical, stamp).pipe(
          Effect.matchEffect({
            onSuccess: (result) =>
              result.moved ? stable.readFile(file) : Effect.succeed(result.bytes),
            onFailure: () => stable.readFile(file),
          }),
        );
      }
      const revalidate = request.policy === "revalidate";
      const physical =
        revalidate || previous === undefined ? yield* stable.realPath(file) : previous;
      const priorVersion = reusable() ? versions.get(physical)?.stamp : undefined;
      const loadIdentity = versionAt(physical, stable).pipe(
        Effect.withSpan("axm.content.version-before-read"),
      );
      const observed =
        !revalidate && priorVersion !== undefined
          ? { stamp: priorVersion, strong: false }
          : yield* reusable() ? identities.read(physical, loadIdentity) : loadIdentity;
      const stamp = observed.stamp;
      if (
        (previous !== undefined && previous !== physical) ||
        (priorVersion !== undefined && priorVersion !== stamp)
      )
        request.changed.add(file);
      if (reusable()) {
        aliases.set(file, physical);
        if (priorVersion !== stamp) versions.set(physical, { stamp });
      }
      const result = yield* capture(physical, stamp, observed.strong);
      if (result.moved) request.changed.add(file);
      return result.bytes;
    });
};
