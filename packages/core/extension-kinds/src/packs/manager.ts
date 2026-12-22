import { inspectAcceptedPackageRetirement } from "@agentxm/workspace-kernel/projection";
import {
  type PackManagerService,
  PackManager,
  type PackMaterializationFacts,
  makeBaseManagerMembers,
  acquireCanonicalForRef,
  listMaterializableFromDisk,
} from "@agentxm/workspace-kernel/materialization";

/**
 * Pack manager service.
 *
 * Implements Pack materialization. Delegates to existing
 * pack materialization functions and workspace service methods.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import {
  acceptedCanonicalOwnership,
  MaterializedTreeInvalid,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  WorkspaceOperations,
  workspaceReadPhaseFor,
  WorkspaceRecords,
  type SetPackArgs,
  computePackPathsForLayout,
  validateExactResolvedVersion,
  computePackManifestContentIdentity,
  gitSourceLockFields,
  pathSourceLockFields,
  registrySourceLockFields,
  decodePackManifestDocument,
  type TreeIntegrity,
} from "@agentxm/workspace-kernel/workspace-state";

import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { fromFileLocation } from "@agentxm/host-primitives";
import { PackDefinitionInvalid, PackInstallStateMissing, PackStagingFailed } from "./errors.js";
import type {
  PackRef,
  RegistryPackRef,
} from "@agentxm/extension-model/unstable/extensions/refs/pack";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import { makeWorkspaceRelativeSourcePath } from "@agentxm/extension-model/unstable/path-types";
import { retireCanonicalDirectory } from "@agentxm/workspace-kernel/acquisition";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";

// Build pack SetPackArgs from a registry ref
const buildSetPackArgs = (
  ref: RegistryPackRef,
  versionRange: Option.Option<string>,
  treeIntegrity: TreeIntegrity,
): Effect.Effect<SetPackArgs> =>
  Effect.gen(function* (): Effect.fn.Return<SetPackArgs> {
    return {
      name: ref.pack.name,
      lockEntry: {
        ...registrySourceLockFields({
          source: ref.source,
          owner: ref.owner,
          name: ref.name,
          version: decodeVersionSync(ref.version),
          integrity: Option.getOrElse(ref.integrity, () => ""),
          publisherBindingId: ref.publisherBindingId,
          treeIntegrity,
        }),
        manifestVersion: ref.version,
        manifestContentIdentity: yield* computePackManifestContentIdentity({
          owner: ref.owner,
          type: "pack",
          name: ref.pack.name,
          version: ref.version,
          dependencies: ref.pack.dependencies,
        }),
        dependencies: ref.pack.dependencies,
      },
      versionRange,
    };
  });

const buildExternalSetPackArgs = (args: {
  readonly ref: Exclude<PackRef, { readonly refType: "registry" | "workspace" }>;
  readonly versionRange: Option.Option<string>;
  readonly treeIntegrity: TreeIntegrity;
  readonly workspaceRelativeLocalSourcePath: Option.Option<string>;
  /** The workspace-relative source view a local Pack and its members were discovered under. */
  readonly workspaceRelativeLocalSourceRoot: Option.Option<string>;
}): Effect.Effect<SetPackArgs> =>
  Effect.gen(function* (): Effect.fn.Return<SetPackArgs> {
    const shared = {
      manifestVersion: args.ref.version,
      manifestContentIdentity: yield* computePackManifestContentIdentity({
        owner: args.ref.owner,
        type: "pack",
        name: args.ref.pack.name,
        version: args.ref.version,
        dependencies: args.ref.pack.dependencies,
      }),
      dependencies: args.ref.pack.dependencies,
    };
    if (args.ref.refType === "package")
      return {
        name: args.ref.pack.name,
        lockEntry: {
          source: { ...args.ref.source, path: args.ref.sourcePath, portable: false },
          identity: { owner: args.ref.owner, name: args.ref.name },
          resolved: args.ref.snapshot,
          treeIntegrity: args.treeIntegrity,
          ...shared,
        },
        versionRange: args.versionRange,
      };
    if (args.ref.refType === "http")
      return {
        name: args.ref.pack.name,
        lockEntry: {
          source: { ...args.ref.source, path: args.ref.sourcePath, portable: false },
          identity: { owner: args.ref.owner, name: args.ref.name },
          resolved: args.ref.snapshot,
          treeIntegrity: args.treeIntegrity,
          ...shared,
        },
        versionRange: args.versionRange,
      };
    if (args.ref.refType === "local") {
      const localSourcePath = args.ref.source.path;
      return {
        name: args.ref.pack.name,
        lockEntry: {
          ...pathSourceLockFields({
            path:
              args.ref.sourcePath ??
              Option.getOrElse(args.workspaceRelativeLocalSourcePath, () => localSourcePath),
            name: args.ref.name,
            treeIntegrity: args.treeIntegrity,
            owner: args.ref.owner,
          }),
          ...shared,
          sourceRoot: Option.match(args.workspaceRelativeLocalSourceRoot, {
            onNone: () => localSourcePath,
            onSome: (relative) =>
              relative === ".." || relative.startsWith("../") ? localSourcePath : relative,
          }),
        },
        versionRange: args.versionRange,
      };
    }
    return {
      name: args.ref.pack.name,
      lockEntry: {
        ...gitSourceLockFields({
          source: args.ref.source,
          selectedPath: Option.fromUndefinedOr(args.ref.sourcePath),
          commit: args.ref.gitCommitSha,
          tree: args.ref.gitTreeSha,
          owner: args.ref.owner,
          name: args.ref.name,
          treeIntegrity: args.treeIntegrity,
        }),
        ...shared,
        ...Option.match(args.ref.source.subPath, {
          onNone: () => ({}),
          onSome: (sourceRoot) => ({ sourceRoot }),
        }),
      },
      versionRange: args.versionRange,
    };
  });

// -----------------------------------------------------------------------------
// Live Layer
// -----------------------------------------------------------------------------

export const PackManagerLive = Layer.effect(
  PackManager,
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const operations = yield* WorkspaceOperations;
    const settings = yield* SettingsReader;
    const lockfile = yield* LockfileReader;
    const records = yield* WorkspaceRecords;
    const currentLayout = () => Ref.getUnsafe(location.layout);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const baseDir = location.baseDir;

    const noContent: PackMaterializationFacts = {
      treeIntegrity: Option.none(),
    };
    const acquired = (treeIntegrity: TreeIntegrity): PackMaterializationFacts => ({
      treeIntegrity: Option.some(treeIntegrity),
    });

    const materializeInstall: PackManagerService["materializeInstall"] = Effect.fn(
      "PackManager.materializeInstall",
    )(function* ({
      ref,
      force,
      nativeInsertionEligible,
    }: {
      readonly ref: PackRef;
      readonly force?: boolean;
      readonly nativeInsertionEligible?: boolean;
    }) {
      if (ref.refType === "registry") {
        yield* validateExactResolvedVersion(`packs.${ref.pack.name}.resolvedVersion`, ref.version);
      }

      const packDir = computePackPathsForLayout(
        path.join,
        currentLayout(),
        ref,
        ref.pack.name,
      ).canonicalPath;
      if (ref.refType === "workspace") {
        if (ref.scope !== location.scope || path.resolve(ref.location) !== path.resolve(packDir)) {
          return yield* new PackDefinitionInvalid({
            detail: `Invalid workspace pack source location: ${ref.location}`,
          });
        }
        // Only the authored package is probed here; acquisition observes an
        // acquired Pack's canonical directory itself.
        if (!(yield* fs.exists(packDir).pipe(Effect.orElseSucceed(() => false)))) {
          return yield* new PackDefinitionInvalid({
            detail: `Workspace pack is missing: ${packDir}`,
          });
        }
        return noContent;
      }
      const accepted = yield* lockfile.entry("pack", ref.pack.name);
      const expected = yield* computePackManifestContentIdentity({
        owner: ref.owner,
        type: "pack",
        name: ref.pack.name,
        version: ref.version,
        dependencies: ref.pack.dependencies,
      });
      const materialized = yield* acquireCanonicalForRef({
        ref,
        baseDir,
        canonicalPath: packDir,
        accepted,
        force: force === true,
        nativeInsertionEligible: nativeInsertionEligible === true,
        // A path or Git selection may advance while the previous accepted
        // tree remains intact. Its lock identity decides reuse eligibility;
        // validation failures must keep their cause instead of triggering a fetch.
        external: {
          reuse: Option.isSome(accepted) && accepted.value.manifestContentIdentity === expected,
        },
        copyFailure: { code: "internal", detail: (target) => `Failed to retain Pack at ${target}` },
        // Validate the exact manifest text read by this staged or retained tree's integrity walk.
        validationFiles: [manifestFilenameForType("pack")],
        validate: (stagingPath, reused) =>
          Effect.gen(function* () {
            const manifestPath = path.join(stagingPath, manifestFilenameForType("pack"));
            const read = reused === undefined ? Option.none() : reused.text(manifestPath);
            const contents = Option.isSome(read)
              ? read.value
              : yield* fs.readFileString(manifestPath).pipe(
                  Effect.mapError(
                    (cause) =>
                      new PackDefinitionInvalid({
                        detail: `Fetched Pack has no readable manifest at ${manifestPath}`,
                        cause,
                      }),
                  ),
                );
            const observed = yield* decodePackManifestDocument(contents);
            if (observed.status !== "decoded") {
              return yield* new PackDefinitionInvalid({
                detail: `Fetched Pack manifest is ${observed.status}: ${manifestPath}`,
              });
            }
            if (observed.contentIdentity !== expected) {
              return yield* new PackDefinitionInvalid({
                detail: `Fetched Pack ${observed.manifest.owner}/packs/${observed.manifest.name}@${observed.manifest.version} does not match the selected Pack ${ref.owner}/packs/${ref.pack.name}@${ref.version} dependency declaration`,
              });
            }
          }),
      }).pipe(
        Effect.mapError((cause) =>
          cause instanceof PackDefinitionInvalid || cause instanceof MaterializedTreeInvalid
            ? cause
            : new PackStagingFailed({ packDir, cause }),
        ),
      );
      return acquired(materialized.treeIntegrity);
    });
    const prepareUninstall = Effect.fn("PackManager.prepareUninstall")(
      function* ({
        target,
        canonical,
      }: Parameters<NonNullable<PackManagerService["prepareUninstall"]>>[0]) {
        const admitted = canonical ?? (yield* acceptedCanonicalOwnership(target));
        // Retaining the selected binding does not settle whether a native registration still uses it.
        return { target, admitted };
      },
      Effect.map(({ target, admitted }) =>
        Effect.gen(function* () {
          const retirement = yield* operations.prepare(
            "observations",
            inspectAcceptedPackageRetirement(target, admitted),
          );
          if (Option.isSome(retirement)) {
            const { directory, references } = retirement.value;
            if (references.length > 0)
              return yield* new PackDefinitionInvalid({
                detail: `Cannot remove Pack while native registrations still reference it at ${references.join(", ")}. Remove those exact registrations explicitly, then retry uninstall.`,
              });
            yield* retireCanonicalDirectory(directory);
          }
          return noContent;
        }),
      ),
    );
    const materializeUninstall: PackManagerService["materializeUninstall"] = Effect.fn(
      "PackManager.materializeUninstall",
    )(function* (args) {
      const withdraw =
        args.prepared ?? (yield* operations.prepare("observations", prepareUninstall(args)));
      return yield* withdraw;
    });

    const buildCurrentPackArgs = (
      ref: PackRef,
      versionRange: Option.Option<string>,
      materialization: Option.Option<PackMaterializationFacts>,
    ) =>
      Effect.gen(function* () {
        if (ref.refType === "workspace") return Option.none();
        const treeIntegrity = materialization.pipe(Option.flatMap((facts) => facts.treeIntegrity));
        if (Option.isNone(treeIntegrity)) {
          return yield* new PackInstallStateMissing({ name: ref.pack.name });
        }
        if (ref.refType === "registry") {
          return Option.some(yield* buildSetPackArgs(ref, versionRange, treeIntegrity.value));
        }
        const workspaceRelativeLocalSourcePath =
          ref.refType === "local"
            ? makeWorkspaceRelativeSourcePath(path, baseDir, fromFileLocation(ref.location))
            : Option.none<string>();
        const workspaceRelativeLocalSourceRoot =
          ref.refType === "local"
            ? makeWorkspaceRelativeSourcePath(path, baseDir, ref.source.path)
            : Option.none<string>();
        return Option.some(
          yield* buildExternalSetPackArgs({
            ref,
            versionRange,
            treeIntegrity: treeIntegrity.value,
            workspaceRelativeLocalSourcePath,
            workspaceRelativeLocalSourceRoot,
          }),
        );
      });

    return {
      ...makeBaseManagerMembers({
        location,
        type: "pack",
        spanPrefix: "PackManager",
        records,
        settings,
        materializeInstall,
        // A Pack restores no content of its own; its members restore theirs.
        retained: () => Effect.succeed(noContent),
      }),
      materializeInstall,
      acquireCanonical: materializeInstall,
      listMaterializable: () =>
        Effect.gen(function* () {
          const phase = yield* workspaceReadPhaseFor(location);
          return yield* listMaterializableFromDisk({
            type: "pack",
            records: phase?.records ?? records,
            env: {
              fs: phase?.fileSystem ?? fs,
              path,
              scope: location.scope,
              layout: currentLayout(),
            },
          });
        }),
      prepareUninstall,
      materializeUninstall,

      acceptedResolution: Effect.fn("PackManager.acceptedResolution")(function* ({
        ref,
        materialization,
      }) {
        const args = yield* buildCurrentPackArgs(ref, Option.none(), materialization);
        return Option.map(args, ({ lockEntry: entry }) => ({
          key: ref.pack.name,
          entry,
        }));
      }),
    } satisfies PackManagerService;
  }),
);
