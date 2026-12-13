/** One reuse-or-acquire decision for canonical extension content. */

import * as Effect from "effect/Effect";
import type { DirectoryPublicationReadback } from "../settlement/index.js";
import type { NativeWriteAuthority } from "../agent-adapters/index.js";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import type * as Config from "effect/Config";
import type { RegistryClientFactory, RegistryClientFailure } from "@agentxm/registry-client";
import {
  type ExtensionRef,
  extensionRefName,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { fromFileLocation } from "@agentxm/host-primitives";
import type { SourceHash } from "@agentxm/extension-model/unstable/sources/source-hash";
import {
  NO_MATERIALIZATION_OBSERVATION,
  type HashedMaterializationFacts,
} from "./manager-contract.js";
import type { PreparedSourceHash } from "./ports/transition-materialization.js";
import type {
  LockEntry,
  PathTraversalDetected,
  TreeIntegrity,
  WalkedFileText,
} from "../workspace-state/index.js";
import {
  selectCanonicalTreeForReuse,
  computeMaterializedTreeIntegrity,
  computeMaterializedTreeDigests,
  observePackageContentHash,
  MaterializedTreeInvalid,
  LockfileReader,
  retainedBindingMatchesRef,
  selectsRetainedPackage,
  retainedPackageBindings,
  retainedPackageKeyForRef,
  selectPublishedPackage,
} from "../workspace-state/index.js";
import { warningText } from "../operations/index.js";
import { extensionRefLifecycleWarnings } from "../resolution/index.js";
import {
  AcquiredContent,
  observeSourceRefContentKey,
  recordMaterializedPackage,
  acquiredDirectoryForRef,
  prepareCanonicalParents,
  materializeExternalPackageWithTreeIntegrity,
  materializeRegistryPackageWithTreeIntegrity,
  recoverCanonicalForInspection,
  recoverCanonicalDirectory,
  type CanonicalDirectoryReplacementError,
  type PackageCopyFailed,
  PackageMaterializationFailed,
  type ArchiveIntegrityMismatch,
} from "../acquisition/index.js";

type AcquirableExtensionRef = Exclude<ExtensionRef, { readonly refType: "workspace" }>;

export interface AcquireCanonicalArgs<E = never> {
  readonly ref: AcquirableExtensionRef;
  readonly baseDir: string;
  readonly canonicalPath: string;
  readonly accepted: Option.Option<LockEntry>;
  readonly force: boolean;
  /** Captured new reachability; missing canonical bytes alone grant no cleanup proof. */
  readonly nativeInsertionEligible?: boolean;
  readonly copyFailure: {
    readonly code: "internal" | "validation";
    readonly detail: (target: string) => string;
  };
  /** Knowledge stages bytes separately; reuse is still judged at canonicalPath. */
  readonly stage?: { readonly baseDir: string; readonly destinationPath: string };
  /**
   * For a staged acquisition only: a digest the caller's own observation of
   * canonicalPath computed in this read phase and found different from the
   * accepted integrity, with nothing written since. The reuse decision
   * refuses reuse from it instead of hashing the same tree again; any other
   * root or accepted integrity is hashed as usual.
   */
  readonly observedMismatch?: Parameters<typeof selectCanonicalTreeForReuse>[0]["observedMismatch"];
  readonly external?: {
    readonly sourcePath?: (packageRoot: string) => string;
    readonly targetPath?: string;
    readonly reuse?: boolean;
  };
  /**
   * Read-only validation's root-relative inputs. The integrity decision that
   * admitted this staged or retained tree supplies those exact file contents.
   */
  readonly validationFiles?: ReadonlyArray<string> | "package-content";
  /** Request only the published bytes or verified text digests the consuming kind needs. */
  readonly publicationReadback?: DirectoryPublicationReadback;
  readonly validate?: (
    stagingPath: string,
    observed?: WalkedFileText,
  ) => Effect.Effect<void, E, FileSystem.FileSystem | Path.Path>;
}

export interface AcquiredCanonical {
  readonly packageRoot: string;
  readonly treeIntegrity: TreeIntegrity;
  readonly reused: boolean;
  readonly publishedFiles?: ReadonlyMap<string, Uint8Array>;
}

/**
 * Acquire and verify the canonical package for one reference, preserving transfer, integrity,
 * validation and replacement failures.
 */
export const acquireCanonicalForRef = <E = never>(
  args: AcquireCanonicalArgs<E>,
): Effect.Effect<
  AcquiredCanonical,
  | E
  | PackageMaterializationFailed
  | PackageCopyFailed
  | ArchiveIntegrityMismatch
  | CanonicalDirectoryReplacementError
  | MaterializedTreeInvalid
  | RegistryClientFailure
  | PathTraversalDetected
  | Config.ConfigError,
  NativeWriteAuthority | FileSystem.FileSystem | Path.Path | RegistryClientFactory
> =>
  Effect.gen(function* () {
    const { ref } = args;
    const acquired = yield* Effect.serviceOption(AcquiredContent);
    const cache = Option.isSome(acquired) ? acquired.value.materializedPackages : undefined;
    const destination = args.external?.targetPath ?? args.canonicalPath;
    const key = JSON.stringify([yield* observeSourceRefContentKey(ref), destination]);
    if (cache !== undefined) {
      const previous = (yield* Ref.get(cache)).get(key);
      if (previous !== undefined) {
        const current = yield* Effect.option(computeMaterializedTreeIntegrity(destination));
        if (Option.isSome(current) && current.value === previous) {
          if (args.validate !== undefined) yield* args.validate(destination);
          return { packageRoot: destination, treeIntegrity: previous, reused: true };
        }
      }
    }
    if (!args.force && Option.isNone(args.accepted) && ref.refType !== "registry") {
      const reader = yield* Effect.serviceOption(LockfileReader);
      const accepted = Option.isNone(reader)
        ? undefined
        : retainedPackageBindings(
            yield* reader.value.lockfile.pipe(
              Effect.mapError(
                (cause) =>
                  new PackageMaterializationFailed({
                    path: args.canonicalPath,
                    step: "prepare-staging",
                    cause,
                  }),
              ),
            ),
          ).find((binding) => binding.packageKey === retainedPackageKeyForRef(ref));
      if (accepted !== undefined) {
        const entry = accepted.entry;
        const sameSnapshot =
          ref.refType === "git-hosted" || ref.refType === "http"
            ? retainedBindingMatchesRef(entry, ref)
            : (yield* computeMaterializedTreeIntegrity(
                yield* acquiredDirectoryForRef(ref, fromFileLocation(ref.location)),
              )) === entry.treeIntegrity;
        if (!sameSnapshot)
          return yield* new MaterializedTreeInvalid({
            root: destination,
            reason:
              "Adding this component would advance an already retained package; update the package before selecting it",
          });
        const current = yield* computeMaterializedTreeIntegrity(destination);
        if (current !== entry.treeIntegrity)
          return yield* new MaterializedTreeInvalid({
            root: destination,
            reason:
              "The retained package has changed; restore its accepted content before adding a component",
          });
        if (args.validate !== undefined) yield* args.validate(destination);
        return { packageRoot: destination, treeIntegrity: current, reused: true };
      }
    }
    const path = yield* Path.Path;
    const inspect =
      ref.refType === "registry" ||
      args.external?.reuse === true ||
      (Option.isSome(args.accepted) &&
        selectsRetainedPackage(path, ref, args.canonicalPath, args.accepted.value))
        ? selectCanonicalTreeForReuse({
            canonicalPath: args.canonicalPath,
            requested:
              ref.refType === "registry"
                ? ref
                : ref.refType === "http"
                  ? {
                      refType: "http",
                      name: extensionRefName(ref),
                      owner: ref.owner,
                      snapshot: ref.snapshot,
                    }
                  : { refType: ref.refType, name: extensionRefName(ref) },
            accepted: args.accepted,
            force: args.force,
            ...(args.stage === undefined || args.observedMismatch === undefined
              ? {}
              : {
                  observedMismatch: args.observedMismatch,
                }),
          })
        : undefined;
    const recovery =
      inspect !== undefined && args.stage === undefined
        ? yield* recoverCanonicalForInspection(args)
        : undefined;
    if (inspect !== undefined) {
      const kept = yield* inspect(
        args.validationFiles === "package-content"
          ? args.validationFiles
          : args.validationFiles?.map((file) => path.join(args.canonicalPath, file)),
      );
      if (Option.isSome(kept)) {
        if (args.validate !== undefined) yield* args.validate(args.canonicalPath, kept.value.read);
        return {
          packageRoot: args.canonicalPath,
          treeIntegrity: kept.value.treeIntegrity,
          reused: true,
        };
      }
    }

    const parentReceipt =
      args.stage === undefined
        ? {
            previous: { root: destination, accepted: Option.getOrUndefined(args.accepted) },
            prepareParents: prepareCanonicalParents({
              canonicalPath:
                ref.refType === "registry"
                  ? args.canonicalPath
                  : (args.external?.targetPath ?? args.canonicalPath),
              eligible: args.nativeInsertionEligible === true,
            }),
          }
        : {};
    if (ref.refType === "registry") {
      const materialized = yield* materializeRegistryPackageWithTreeIntegrity<
        E | PackageMaterializationFailed,
        NativeWriteAuthority | FileSystem.FileSystem | Path.Path
      >({
        baseDir: args.stage?.baseDir ?? args.baseDir,
        transient: args.stage !== undefined,
        ...parentReceipt,
        destinationPath: args.stage?.destinationPath ?? args.canonicalPath,
        sourceLocation: ref.source.location,
        owner: ref.owner,
        type: ref.type,
        name: ref.name,
        version: ref.version,
        integrity: ref.integrity,
        publisherBindingId: ref.publisherBindingId,
        lifecycleWarnings: extensionRefLifecycleWarnings(ref).map(warningText),
        messages: {
          integrityMismatchDetail: `Integrity mismatch for ${ref.type}:${ref.name}@${ref.version}`,
        },
        ...(args.validate === undefined ? {} : { validate: args.validate }),
        ...(args.validationFiles === undefined ? {} : { validationFiles: args.validationFiles }),
        ...(args.publicationReadback === undefined
          ? {}
          : { publicationReadback: args.publicationReadback }),
        ...(recovery === undefined ? {} : { recovered: recovery }),
      });
      return {
        packageRoot: materialized.canonicalPath,
        treeIntegrity: materialized.treeIntegrity,
        ...(materialized.publishedFiles === undefined
          ? {}
          : { publishedFiles: materialized.publishedFiles }),
        reused: false,
      } satisfies AcquiredCanonical;
    }

    const source = yield* Effect.result(
      acquiredDirectoryForRef(ref, fromFileLocation(ref.location)).pipe(
        Effect.map((root) => args.external?.sourcePath?.(root) ?? root),
      ),
    );
    // Replacement recovers the destination immediately before staging. If it
    // cannot run, finish the promised recovery before returning a source
    // failure, inspecting the tree in place, or writing another destination.
    if (
      args.external?.reuse === true &&
      args.stage === undefined &&
      inspect === undefined &&
      (Result.isFailure(source) ||
        path.resolve(destination) !== path.resolve(args.canonicalPath) ||
        path.resolve(fromFileLocation(source.success)) === path.resolve(args.canonicalPath))
    )
      yield* recoverCanonicalDirectory({
        baseDir: args.baseDir,
        canonicalPath: args.canonicalPath,
      });
    if (Result.isFailure(source)) return yield* source.failure;
    const materialized = yield* materializeExternalPackageWithTreeIntegrity<
      E | PackageMaterializationFailed,
      NativeWriteAuthority | FileSystem.FileSystem | Path.Path
    >({
      baseDir: args.stage?.baseDir ?? args.baseDir,
      transient: args.stage !== undefined,
      ...parentReceipt,
      canonicalPath: args.external?.targetPath ?? args.stage?.destinationPath ?? args.canonicalPath,
      sourceLocation: source.success,
      copyFailureCode: args.copyFailure.code,
      copyFailureDetail: args.copyFailure.detail,
      ...(args.validate === undefined ? {} : { validate: args.validate }),
      ...(args.validationFiles === undefined ? {} : { validationFiles: args.validationFiles }),
      ...(args.publicationReadback === undefined
        ? {}
        : { publicationReadback: args.publicationReadback }),
    });
    return {
      packageRoot: materialized.canonicalPath,
      treeIntegrity: materialized.treeIntegrity,
      ...(materialized.publishedFiles === undefined
        ? {}
        : { publishedFiles: materialized.publishedFiles }),
      reused: false,
    } satisfies AcquiredCanonical;
  }).pipe(
    Effect.tap((materialized) =>
      args.stage === undefined
        ? selectPublishedPackage(materialized.packageRoot).pipe(
            Effect.andThen(
              recordMaterializedPackage(
                args.ref,
                args.external?.targetPath ?? args.canonicalPath,
                materialized.treeIntegrity,
              ),
            ),
          )
        : Effect.void,
    ),
  );

interface WorkspaceRefLocation<Err> {
  readonly ref: Extract<ExtensionRef, { readonly refType: "workspace" }>;
  readonly scope: "project" | "user";
  readonly canonicalPath: string;
  readonly invalid: (detail: string) => Err;
}

/** Admit a workspace ref only at the canonical authored location. */
export const verifyWorkspaceRefLocation = <Err>(
  args: WorkspaceRefLocation<Err>,
): Effect.Effect<void, Err, Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    if (
      args.ref.scope !== args.scope ||
      path.resolve(args.ref.location) !== path.resolve(args.canonicalPath)
    ) {
      return yield* Effect.fail(
        args.invalid(`Invalid workspace ${args.ref.type} source location: ${args.ref.location}`),
      );
    }
    yield* selectPublishedPackage(args.canonicalPath);
  });

/**
 * An authored package stays in place. Always walk it for integrity, computing
 * its content hash in the same walk unless the caller already hashed this root.
 */
export const materializeWorkspacePackage = <Err>(
  args: WorkspaceRefLocation<Err>,
  prepared?: PreparedSourceHash,
) =>
  Effect.gen(function* () {
    yield* verifyWorkspaceRefLocation(args);
    const path = yield* Path.Path;
    const packageRoot = args.ref.location;
    if (prepared !== undefined && path.resolve(prepared.root) === path.resolve(packageRoot)) {
      return {
        packageRoot,
        treeIntegrity: yield* computeMaterializedTreeIntegrity(packageRoot),
        contentHash: prepared.hash,
      };
    }
    return { packageRoot, ...(yield* computeMaterializedTreeDigests(packageRoot)) };
  });

/** Validate the installed manifest before observing any outstanding package hash. */
export const observeInstalledPackage = <E, R>(
  installed: Pick<AcquiredCanonical, "packageRoot" | "treeIntegrity"> & {
    readonly contentHash?: SourceHash;
  },
  readManifest: (root: string) => Effect.Effect<unknown, E, R>,
) =>
  Effect.gen(function* () {
    const { packageRoot, treeIntegrity, contentHash } = installed;
    yield* readManifest(packageRoot);
    const sourceHash = contentHash ?? (yield* observePackageContentHash(packageRoot));
    return {
      observation: NO_MATERIALIZATION_OBSERVATION,
      treeIntegrity: Option.some(treeIntegrity),
      sourceHash: Option.some(sourceHash),
    } satisfies HashedMaterializationFacts;
  });
