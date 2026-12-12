import { selectedExecutionDirectory } from "./execution-directory.js";
import {
  nativeInode,
  observeNativeReferent,
  type NativeReferentObservation,
} from "./native-inode.js";
import { hasForeignWorkspaceMarker } from "./workspace-markers.js";
import * as Effect from "effect/Effect";
import * as Duration from "effect/Duration";
import * as Context from "effect/Context";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import type { NativeDirectoryInputs } from "./declared-native-locations.js";
import {
  assertResolvedNativeMutationWithin,
  NativeLocationError,
  CanonicalNativePath,
  NativeResolutionRoot,
  resolveObservedNativeEntry,
  resolveNativeTargetAndRoots,
  type ObservedNativeEntry,
  resolveNativeReferent,
  type NativeEntryAddress,
} from "./native-address.js";
import { isLexicallyWithin } from "@agentxm/host-primitives";

const rootPorts = Symbol("native root observation ports");
export interface NativeRootPortBinding {
  readonly [rootPorts]?: {
    readonly fs: FileSystem.FileSystem;
    readonly path: Path.Path;
    readonly canonical: Context.Service.Shape<typeof CanonicalNativePath>;
    readonly content?: { readonly root: NativeEntryAddress; readonly file: NativeEntryAddress };
  };
}
/**
 * Check whether captured root evidence still belongs to the active filesystem, path and spelling
 * services.
 */
export const matchesRootPort = (binding: NativeRootPortBinding | ObservedNativeEntry) =>
  Effect.gen(function* () {
    const ports = rootPorts in binding ? binding[rootPorts] : undefined;
    return (
      ports !== undefined &&
      ports.fs === (yield* FileSystem.FileSystem) &&
      ports.path === (yield* Path.Path) &&
      ports.canonical === (yield* CanonicalNativePath) &&
      (yield* NativeResolutionRoot) === undefined
    );
  });

/** Confirm the same ordinary file and its directly containing authorized root
 * before reusing their physical spellings from the end of file-lock admission. */
export const admittedContentAddress = (
  admission: NativeRootPortBinding | undefined,
  roots: ReadonlyArray<string>,
  target: string,
  ownerRoot: string,
) =>
  Effect.gen(function* () {
    const proof = admission?.[rootPorts]?.content;
    if (
      !admission ||
      !proof ||
      proof.root.lexicalPath !== ownerRoot ||
      roots.length !== 1 ||
      roots[0] !== ownerRoot ||
      proof.file.lexicalPath !== target ||
      !(yield* matchesRootPort(admission))
    )
      return undefined;
    const fs = yield* FileSystem.FileSystem;
    const unchanged = (entry: NativeEntryAddress, type: "Directory" | "File") =>
      fs.lstat(entry.lexicalPath).pipe(
        Effect.map(
          (info) =>
            info.type === type &&
            (type === "Directory" || Option.contains(info.nlink, 1n)) &&
            String(info.dev) === entry.device &&
            Option.getOrUndefined(nativeInode(info)) === entry.inode,
        ),
        Effect.orElseSucceed(() => false),
      );
    if (!(yield* unchanged(proof.root, "Directory"))) return undefined;
    return (yield* unchanged(proof.file, "File")) ? proof.file : undefined;
  });

export interface ConcurrentNativeEntryReader {
  (target: string): ReturnType<typeof resolveObservedNativeEntry>;
}

/** Bounded fan-out of preliminary native inspections. Each overlapping call may join
 * the same physical read. After completion, the next caller opens the path afresh. */
export const concurrentNativeEntryReads = (
  targets: readonly string[],
): Effect.Effect<ConcurrentNativeEntryReader, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const canonical = yield* CanonicalNativePath;
    const binding = { [rootPorts]: { fs, path, canonical } };
    const entries = new Map<string, ReturnType<typeof resolveObservedNativeEntry>>();
    for (const target of new Set(targets)) {
      entries.set(
        target,
        yield* Effect.cachedWithTTL(resolveObservedNativeEntry(target), Duration.zero),
      );
    }
    return (target: string) =>
      Effect.gen(function* () {
        const pending = entries.get(target);
        return yield* pending && (yield* matchesRootPort(binding))
          ? pending
          : resolveObservedNativeEntry(target);
      });
  });

/** Only roots captured from the selected scope's explicit native inputs grant authority. */
export const nativeAuthorityRoots = (
  path: Path.Path,
  args: { readonly workspaceRoot: string; readonly scope: "project" | "user" },
  inputs: NativeDirectoryInputs,
): ReadonlyArray<string> => [
  ...new Set([
    path.resolve(args.workspaceRoot),
    ...(args.scope === "project"
      ? []
      : [
          inputs.xdgConfigRoot,
          ...Object.values(inputs.userConfigRootOverrides ?? {}),
          ...Object.values(inputs.selectedFiles ?? {})
            .filter((file): file is string => file !== undefined && path.isAbsolute(file))
            .map((file) => path.dirname(file)),
        ]
          .filter((root): root is string => root !== undefined && root.trim().length > 0)
          .map((root) => path.resolve(args.workspaceRoot, root))),
  ]),
];

const ordinaryRootIdentity = (observed: ObservedNativeEntry, physical: string) =>
  observed.address.kind === "directory" &&
  observed.address.lexicalPath === physical &&
  observed.address.referentPath === physical
    ? Option.getOrUndefined(observed.referent)
    : undefined;

const directoryIdentity = (target: string, observed?: NativeReferentObservation) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const info = observed ?? observeNativeReferent(yield* fs.stat(target));
    if (info.type !== "Directory" || info.inode === undefined || info.birthtime === undefined) {
      return yield* new NativeLocationError({
        target,
        reason: "unreadable",
        cause: "native-root-identity-unavailable",
      });
    }
    return { device: info.device, inode: info.inode, birthtime: info.birthtime, mode: info.mode };
  });

export interface NativeAuthorityRootWitness {
  readonly nativeRoot: string;
  readonly observed: Option.Option<{
    readonly physicalRoot: string;
    readonly entryPath: string;
    readonly linkTarget: string | undefined;
    readonly anchorPath: string;
    readonly anchor: {
      readonly device: string;
      readonly inode: string;
      readonly birthtime: number;
      readonly mode: number;
    };
    readonly parentPath: string;
    readonly parent: {
      readonly device: string;
      readonly inode: string;
      readonly birthtime: number;
      readonly mode: number;
    };
  }>;
}

/** Write-capable selections pin roots before control reaches the operation. A
 * query can still demand a native read admission, without making every query capture roots. */
export const NativeRootCaptureTiming = Context.Reference<"selection" | "first-use">(
  "@agentxm/workspace-kernel/locations/NativeRootCaptureTiming",
  { defaultValue: () => "selection" },
);

const resolveAuthorityRoot = (nativeRoot: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const observed = yield* resolveObservedNativeEntry(nativeRoot);
    const { address } = observed;
    const physicalRoot = address.referentPath;
    if (physicalRoot === undefined)
      return yield* new NativeLocationError({ target: nativeRoot, reason: "dangling-leaf" });
    // Creation can introduce this exact root, never undeclared missing ancestors.
    const anchorPath = address.kind === "absent" ? path.dirname(physicalRoot) : physicalRoot;
    return {
      physicalRoot,
      entryPath: address.entryPath,
      linkTarget: address.linkTarget,
      anchorPath,
      identity: ordinaryRootIdentity(observed, anchorPath),
    };
  });

/** Pin the selected native roots and the identities of their physical parents. */
export const captureNativeAuthorityRoots = (
  roots: ReadonlyArray<string>,
  execution?: Effect.Success<typeof selectedExecutionDirectory>,
) =>
  Effect.forEach(roots, (nativeRoot) =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const { identity, ...route } =
        execution?.root === nativeRoot && execution.traversed
          ? {
              physicalRoot: nativeRoot,
              entryPath: nativeRoot,
              linkTarget: undefined,
              anchorPath: nativeRoot,
              identity: execution.traversed,
            }
          : yield* resolveAuthorityRoot(nativeRoot);
      const anchor = yield* directoryIdentity(route.anchorPath, identity);
      const parentPath = path.dirname(route.physicalRoot);
      const parent =
        route.anchorPath === parentPath ? anchor : yield* directoryIdentity(parentPath);
      return { ...route, anchor, parentPath, parent };
    }).pipe(
      Effect.option,
      Effect.map((observed) => ({ nativeRoot, observed })),
    ),
  );

/**
 * Prepare root witnesses for selection or first demand, preferring any witnesses shared by the
 * enclosing admission.
 */
export const prepareNativeAuthorityRoots = <R = never>(
  roots: ReadonlyArray<string>,
  shared?: Effect.Effect<ReadonlyArray<NativeAuthorityRootWitness> | undefined, never, R>,
) =>
  Effect.gen(function* () {
    const initial = (yield* NativeRootCaptureTiming) === "selection";
    const capture = Effect.gen(function* () {
      const existing = shared && (yield* shared);
      if (existing) return existing;
      // Only the invocation's initial pin can consume the directory selected by
      // its CLI. Later native admission compares that pin with a live route.
      return yield* captureNativeAuthorityRoots(
        roots,
        initial ? yield* selectedExecutionDirectory : undefined,
      );
    });
    if (initial) return Effect.succeed(yield* capture);
    // Deferred selection must still use the original filesystem rather than an overlay.
    return yield* Effect.cached(
      capture.pipe(Effect.provide(yield* Effect.context<Effect.Services<typeof capture>>())),
    );
  });

const verifyRoot = (
  witness: NativeAuthorityRootWitness,
  address: NativeEntryAddress,
  identity: NativeReferentObservation | undefined,
) =>
  Effect.gen(function* () {
    if (Option.isNone(witness.observed)) return false;
    const expected = witness.observed.value;
    if (
      address.referentPath !== expected.physicalRoot ||
      address.entryPath !== expected.entryPath ||
      address.linkTarget !== expected.linkTarget
    )
      return false;
    const anchor = yield* directoryIdentity(
      expected.anchorPath,
      expected.anchorPath === expected.physicalRoot ? identity : undefined,
    );
    if (JSON.stringify(anchor) !== JSON.stringify(expected.anchor)) return false;
    const parent =
      expected.parentPath === expected.anchorPath
        ? anchor
        : yield* directoryIdentity(expected.parentPath);
    return JSON.stringify(parent) === JSON.stringify(expected.parent);
  }).pipe(Effect.catch(() => Effect.succeed(false)));

/**
 * Select one bounded physical root; a failed selected root never falls back to broader authority.
 *
 * `observedRoots` are the resolutions an earlier assertion of the same
 * read-only caller returned, with nothing written in between; they stand in
 * for resolving each root again only when they name exactly `roots`, in order,
 * and never alongside `witnesses`, which always resolve live.
 */
export const assertNativeMutationWithinRoots = (
  roots: ReadonlyArray<string>,
  target: string,
  mutation: "entry" | "content" | "children" = "entry",
  ownerRoot: string,
  witnesses?: ReadonlyArray<NativeAuthorityRootWitness>,
  observedRoots?:
    | ReadonlyArray<{
        readonly nativeRoot: string;
        readonly address: Option.Option<NativeEntryAddress>;
      }>
    | ConcurrentNativeEntryReader,
  observeDirectory?: (directory: string, referent: NativeReferentObservation) => void,
): Effect.Effect<
  NativeRootPortBinding & {
    readonly nativeRoot: string;
    readonly address: NativeEntryAddress;
    readonly referent: ObservedNativeEntry["referent"];
    readonly physicalOwnerRoot: string;
    readonly ownerReferent: NativeReferentObservation | undefined;
    /** The selected root as this assertion resolved it. */
    readonly root: {
      readonly physicalRoot: string;
      readonly linkTarget: string | undefined;
      /**
       * An existing directory, not a link, at its own physical spelling: its
       * `physicalRoot` is the root's live referent and it had no link target
       * when this assertion observed it.
       */
      readonly ordinary: boolean;
    };
    /**
     * Every root as this assertion resolved it, or took it from
     * `observedRoots`; a root that failed to resolve is `None`.
     */
    readonly rootResolutions: ReadonlyArray<{
      readonly nativeRoot: string;
      readonly address: Option.Option<NativeEntryAddress>;
    }>;
  },
  NativeLocationError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const { observedTarget, observations } = yield* resolveNativeTargetAndRoots(
      target,
      typeof observedRoots === "function" || observedRoots === undefined || witnesses !== undefined
        ? roots
        : [],
    );
    const { address } = observedTarget;
    const boundary = mutation === "entry" ? address.entryPath : address.referentPath;
    if (boundary === undefined)
      return yield* new NativeLocationError({ target, reason: "dangling-leaf" });
    const candidates: Array<{
      readonly nativeRoot: string;
      readonly physicalRoot: string;
      readonly address: NativeEntryAddress;
      readonly identity: NativeReferentObservation | undefined;
    }> = [];
    const observed =
      witnesses === undefined &&
      observedRoots !== undefined &&
      typeof observedRoots !== "function" &&
      observedRoots.length === roots.length &&
      observedRoots.every((observedRoot, index) => observedRoot.nativeRoot === roots[index])
        ? observedRoots
        : undefined;
    const readRoot =
      witnesses === undefined && typeof observedRoots === "function"
        ? observedRoots
        : resolveObservedNativeEntry;
    const rootResolutions: Array<{
      readonly nativeRoot: string;
      readonly address: Option.Option<NativeEntryAddress>;
    }> = [];
    for (const [index, nativeRoot] of roots.entries()) {
      const prior = observed?.[index];
      const acquired = observations.get(path.resolve(nativeRoot));
      const root =
        prior !== undefined
          ? Option.none<ObservedNativeEntry>()
          : path.resolve(nativeRoot) === observedTarget.address.lexicalPath
            ? Option.some(observedTarget)
            : acquired
              ? Option.some(acquired)
              : yield* readRoot(nativeRoot).pipe(Effect.option);
      const rootAddress =
        prior?.address ?? Option.map(root, (value) => Object.freeze({ ...value.address }));
      rootResolutions.push(Object.freeze({ nativeRoot, address: rootAddress }));
      if (
        Option.isSome(rootAddress) &&
        rootAddress.value.referentPath !== undefined &&
        isLexicallyWithin(path, rootAddress.value.referentPath, boundary)
      )
        candidates.push({
          nativeRoot,
          physicalRoot: rootAddress.value.referentPath,
          address: rootAddress.value,
          identity: Option.isSome(root)
            ? ordinaryRootIdentity(root.value, rootAddress.value.referentPath)
            : undefined,
        });
    }
    const selected = candidates.sort(
      (left, right) => right.physicalRoot.length - left.physicalRoot.length,
    )[0];
    if (selected === undefined) return yield* new NativeLocationError({ target, reason: "escape" });
    if (witnesses !== undefined) {
      const witness = witnesses.find((entry) => entry.nativeRoot === selected.nativeRoot);
      if (
        witness === undefined ||
        !(yield* verifyRoot(witness, selected.address, selected.identity))
      )
        return yield* new NativeLocationError({
          target,
          reason: "unreadable",
          cause: "native-root-changed",
        });
    }
    const knownOwner = candidates.find(
      (candidate) => path.resolve(candidate.nativeRoot) === path.resolve(ownerRoot),
    );
    const physicalOwner = knownOwner?.physicalRoot ?? (yield* resolveNativeReferent(ownerRoot));
    // Routing into a declared XDG/vendor root must not hide an enclosing
    // independent workspace. Walk only the bounded ancestor chain up to the
    // selected owner's common ancestor; never discover arbitrary descendants.
    let ancestor = selected.physicalRoot;
    while (ancestor !== physicalOwner) {
      const runtimeMarker = path.join(ancestor, ".axm");
      const conflict = yield* hasForeignWorkspaceMarker(ancestor, {
        allowRuntimeDirectory: isLexicallyWithin(path, runtimeMarker, physicalOwner),
        publishingParent: mutation === "children" ? boundary : path.dirname(boundary),
      });
      if (conflict) return yield* new NativeLocationError({ target, reason: "workspace-conflict" });
      if (isLexicallyWithin(path, ancestor, physicalOwner)) break;
      const parent = path.dirname(ancestor);
      if (parent === ancestor) break;
      ancestor = parent;
    }
    const rootAddress = selected.address;
    const ordinaryAt = (entry: NativeEntryAddress, spelling: string, kind: "file" | "directory") =>
      entry.kind === kind &&
      entry.inode !== undefined &&
      entry.lexicalPath === spelling &&
      entry.entryPath === spelling &&
      entry.referentPath === spelling;
    const content =
      mutation === "content" &&
      selected.nativeRoot === ownerRoot &&
      path.dirname(address.lexicalPath) === ownerRoot &&
      ordinaryAt(rootAddress, ownerRoot, "directory") &&
      ordinaryAt(address, address.lexicalPath, "file")
        ? { root: rootAddress, file: address }
        : undefined;
    const fs = yield* FileSystem.FileSystem;
    const canonical = yield* CanonicalNativePath;
    return {
      ...((canonical === undefined || canonical.fileSystem === fs) &&
      (yield* NativeResolutionRoot) === undefined
        ? {
            [rootPorts]: {
              fs,
              path,
              canonical,
              ...(content ? { content } : {}),
            },
          }
        : {}),
      nativeRoot: selected.nativeRoot,
      referent: observedTarget.referent,
      physicalOwnerRoot: physicalOwner,
      ownerReferent: knownOwner?.identity,
      rootResolutions: Object.freeze(rootResolutions),
      root: {
        physicalRoot: selected.physicalRoot,
        linkTarget: rootAddress.linkTarget,
        ordinary:
          rootAddress.kind === "directory" &&
          rootAddress.linkTarget === undefined &&
          rootAddress.referentPath === rootAddress.lexicalPath,
      },
      address: yield* assertResolvedNativeMutationWithin({
        physicalRoot: selected.physicalRoot,
        physicalOwnerRoot: physicalOwner,
        target,
        mutation,
        address,
        ...(observeDirectory ? { observeDirectory } : {}),
      }),
    };
  }).pipe(
    Effect.mapError((cause) =>
      cause instanceof NativeLocationError
        ? cause
        : new NativeLocationError({ target, reason: "unreadable", cause }),
    ),
  );
