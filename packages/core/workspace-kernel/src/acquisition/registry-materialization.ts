/**
 * Registry-backed canonical package materialization.
 *
 * The canonical-directory staging and swap machinery lives in
 * `canonical-directory.ts`, beside the external-source twin
 * `materializeExternalPackageWithTreeIntegrity`; this module owns only the
 * registry fetch, verify, and extract path.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import type * as Config from "effect/Config";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import type { Version } from "@agentxm/extension-model/unstable/version-constraints";
import {
  RegistryClientFactory,
  VerifiedArchive,
  withBufferedArchiveBudget,
  type GetExtensionPackageArgs,
  type RegistryClientFailure,
} from "@agentxm/registry-client";
import type {
  ExtensionName,
  ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import { makeThrottledUnitProgress, observeChildUnit } from "../operations/index.js";
import { type MaterializedTreeInvalid, type TreeIntegrity } from "../workspace-state/index.js";
import { acquiredRegistryPackageFiles } from "./acquired-content.js";
import {
  recoverCanonicalDirectory,
  inspectMaterializedPackage,
  type MaterializedPackageValidation,
  replaceCanonicalDirectoryWithInspection,
  type CanonicalDirectoryReplacementError,
  type RecoverCanonicalDirectoryArgs,
  type MaterializedPackage,
} from "./canonical-directory.js";
import { copyExtensionDirectory } from "./copy-directory.js";
import { ArchiveIntegrityMismatch, PackageMaterializationFailed } from "./errors.js";
import { extractExternalArchive } from "./external-archive.js";

import type { RegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
interface RegistryPackageMaterializationMessages {
  readonly integrityMismatchDetail: string;
}

export interface MaterializeRegistryPackageArgs<
  E = never,
  R = never,
> extends MaterializedPackageValidation<E, R> {
  readonly baseDir: string;
  readonly transient?: boolean;
  readonly prepareParents?: Effect.Effect<Effect.Effect<void, E, R>, E, R>;
  /**
   * Canonical installed path for this extension. Bytes always land in a sibling
   * staging directory first and are swapped in after validation.
   */
  readonly destinationPath: string;
  readonly sourceLocation: RegistryEndpoint;
  readonly owner: Handle;
  readonly type: ExtensionType;
  readonly name: ExtensionName;
  readonly version: Version;
  readonly integrity: Option.Option<string>;
  readonly publisherBindingId: string;
  readonly lifecycleWarnings?: ReadonlyArray<string>;
  readonly messages: RegistryPackageMaterializationMessages;
  /** The reuse decision's recovery of `destinationPath` earlier in this acquisition. */
  readonly recovered?: RecoverCanonicalDirectoryArgs["recovered"];
}

/**
 * Fetch, verify, and extract a registry package into `destinationPath`.
 *
 * Always writes. Whether new bytes are needed at all is
 * `canReuseInstalledPackage`'s decision, which the caller makes against the
 * canonical installed path before choosing a destination.
 *
 * Registry client and archive-extraction failures stay typed in the channel;
 * the application boundary converts them once.
 */
export const materializeRegistryPackageWithTreeIntegrity = Effect.fnUntraced(function* <
  E = never,
  R = never,
>(
  args: MaterializeRegistryPackageArgs<E, R>,
): Effect.fn.Return<
  MaterializedPackage,
  | E
  | Config.ConfigError
  | RegistryClientFailure
  | ArchiveIntegrityMismatch
  | CanonicalDirectoryReplacementError
  | MaterializedTreeInvalid,
  R | FileSystem.FileSystem | Path.Path | RegistryClientFactory
> {
  // Reading the transition's acquisition table performs no source I/O. A ready
  // directory goes directly to replacement, which recovers the destination
  // immediately before staging. Recover before any actual fetch or lookup failure.
  const acquisition = yield* Effect.result(
    acquiredRegistryPackageFiles({
      sourceLocation: args.sourceLocation,
      owner: args.owner,
      type: args.type,
      name: args.name,
      version: args.version,
      integrity: args.integrity,
      publisherBindingId: args.publisherBindingId,
    }),
  );
  if (
    args.transient !== true &&
    (args.recovered !== undefined ||
      Result.isFailure(acquisition) ||
      Option.isNone(acquisition.success))
  ) {
    yield* recoverCanonicalDirectory({
      baseDir: args.baseDir,
      canonicalPath: args.destinationPath,
      ...(args.recovered === undefined ? {} : { recovered: args.recovered }),
    });
  }
  if (Result.isFailure(acquisition))
    return yield* new PackageMaterializationFailed({
      path: args.destinationPath,
      step: "prepare-staging",
      cause: acquisition.failure,
    });
  const acquired = acquisition.success;

  const publish = (
    populate: (
      stagingPath: string,
    ) => Effect.Effect<void, PackageMaterializationFailed, FileSystem.FileSystem | Path.Path>,
  ) =>
    replaceCanonicalDirectoryWithInspection<
      TreeIntegrity,
      E | RegistryClientFailure | MaterializedTreeInvalid | PackageMaterializationFailed,
      R | FileSystem.FileSystem | Path.Path
    >({
      baseDir: args.baseDir,
      canonicalPath: args.destinationPath,
      ...(args.transient === undefined ? {} : { transient: args.transient }),
      ...(args.prepareParents === undefined ? {} : { prepareParents: args.prepareParents }),
      populate,
      ...(args.publicationReadback === undefined
        ? {}
        : { publicationReadback: args.publicationReadback }),
      inspect: (stage) => inspectMaterializedPackage(stage, args),
    }).pipe(
      Effect.map((result): MaterializedPackage => ({
        canonicalPath: result.canonicalPath,
        treeIntegrity: result.inspection,
        ...(result.publishedFiles === undefined ? {} : { publishedFiles: result.publishedFiles }),
      })),
    );

  // A tree the transition already acquired is copied: no archive is buffered.
  if (Option.isSome(acquired)) {
    const directory = acquired.value.directory;
    return yield* publish((stagingPath) =>
      copyExtensionDirectory(directory, stagingPath).pipe(
        Effect.mapError(
          (cause) =>
            new PackageMaterializationFailed({
              path: stagingPath,
              step: "prepare-staging",
              cause,
            }),
        ),
      ),
    );
  }

  // The buffered-archive reservation covers the fetched archive from download
  // through extraction, inspection, and the swap.
  return yield* withBufferedArchiveBudget(
    Effect.gen(function* () {
      const client = yield* (yield* RegistryClientFactory).forEndpoint(args.sourceLocation);
      // Continuous download progress reaches the lifecycle broadcast throttled:
      // tens of events per archive, attributed to the unit that is running and
      // to the attempt the request policy is on.
      const reportProgress = yield* makeThrottledUnitProgress({ unit: "bytes" });
      const packageArgs: GetExtensionPackageArgs = Option.match(args.integrity, {
        onNone: () => ({
          owner: args.owner,
          type: args.type,
          name: args.name,
          version: Option.some(args.version),
          onProgress: (progress) => reportProgress(progress.done, progress.total, progress.attempt),
        }),
        onSome: (integrity) => ({
          owner: args.owner,
          type: args.type,
          name: args.name,
          exact: {
            version: args.version,
            integrity,
            publisherBindingId: args.publisherBindingId,
            ...(args.lifecycleWarnings === undefined
              ? {}
              : { lifecycleWarnings: args.lifecycleWarnings }),
          },
          onProgress: (progress) => reportProgress(progress.done, progress.total, progress.attempt),
        }),
      });
      const { archive, verified, warnings } = yield* client.getExtensionPackage(packageArgs);
      const distinctWarnings = [
        ...new Set([...(args.lifecycleWarnings ?? []), ...(warnings ?? [])]),
      ];
      yield* Effect.forEach(distinctWarnings, (warning) => Effect.logWarning(warning), {
        discard: true,
      });
      if (Option.isSome(args.integrity)) {
        if (
          verified?.covers(archive, args.integrity.value) !== true &&
          Option.isNone(yield* VerifiedArchive.check(archive, args.integrity.value))
        ) {
          return yield* new ArchiveIntegrityMismatch({
            subject: args.messages.integrityMismatchDetail,
          });
        }
      }
      return yield* publish((stagingPath) =>
        observeChildUnit(
          {
            id: `registry-extract:${args.owner}/${args.type}/${args.name}`,
            label: `extracting ${args.name}`,
          },
          extractExternalArchive(archive, "zip", stagingPath).pipe(
            Effect.mapError(
              (cause) =>
                new PackageMaterializationFailed({
                  path: stagingPath,
                  step: "prepare-staging",
                  cause,
                }),
            ),
          ),
        ),
      );
    }),
  );
});
