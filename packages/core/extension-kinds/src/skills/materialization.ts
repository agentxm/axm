/**
 * Canonical skill materialization per source kind, plus the per-agent artifact
 * writers the skill projections apply.
 *
 * Every function keeps the platform in `R`; nothing captures a `FileSystem` or
 * `Path` into a closure or provides one at a leaf.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as FileSystem from "effect/FileSystem";
import { fromFileLocation } from "@agentxm/host-primitives";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { PlatformError } from "effect/PlatformError";
import {
  assertNativeMutationWithinRoots,
  concurrentNativeEntryReads,
  type ConcurrentNativeEntryReader,
  assertResolvedNoPhysicalOverlap,
  resolveNativeEntry,
  resolveObservedNativeEntry,
  resolveNativeReferent,
  NativeLocationError,
  type ObservedNativeEntry,
  type NativeEntryAddress,
  captureCopiedDirectory,
  copiedDirectoryReceiptPath,
  copiedDirectoryIsCurrentAt,
  copiedDirectoryCanReplaceWith,
  readCopiedDirectory,
  readCopiedDirectoryAt,
} from "@agentxm/workspace-kernel/locations";
import {
  NativeWriteAuthority,
  prepareNativeParentDirectories,
} from "@agentxm/workspace-kernel/agent-adapters";
import { SkillActivationUnsupported, SkillMaterializationFailed } from "./errors.js";
import { acquireCanonicalForRef } from "@agentxm/workspace-kernel/materialization";
import {
  validatePathSafety,
  type SkillLockEntry,
  type TreeIntegrity,
  computeSkillPathsForLayout,
  type SkillPathSource,
  type WorkspaceLayout,
  type WalkedFileText,
  createSymlink,
} from "@agentxm/workspace-kernel/workspace-state";
import type {
  SkillExtensionRef,
  WorkspaceSkillRef,
} from "@agentxm/extension-model/unstable/extensions/refs/skill";
import {
  protectWorkspacePath,
  recordFootprint,
  retireCopiedDirectory,
  retireWorkspacePath,
} from "@agentxm/workspace-kernel/settlement";
import {
  validateAxmSkillCandidate,
  validateAxmSkillCandidateReadingSkillMd,
} from "@agentxm/workspace-kernel/resolution";
import {
  copyExtensionDirectory,
  acquiredDirectoryForRef,
} from "@agentxm/workspace-kernel/acquisition";

/**
 * Git-hosted and local skills share one shape: the package is already on disk,
 * so the canonical tree is either the same directory or a copy of it.
 */
const materializeFromDisk = (
  ref: Extract<SkillExtensionRef, { refType: "git-hosted" | "local" | "http" }>,
  sanitizedName: string,
  baseDir: string,
  layout: WorkspaceLayout,
  reuse: CanonicalReuseContext,
) =>
  Effect.gen(function* () {
    const pathService = yield* Path.Path;
    const { canonicalPath, skillSrcPath } = computeSkillPathsForLayout(
      pathService.join,
      layout,
      ref,
      sanitizedName,
    );
    yield* validatePathSafety(pathService, baseDir, canonicalPath);
    const packageRoot = yield* acquiredDirectoryForRef(ref, fromFileLocation(ref.location));
    const bodyPath = pathService.join(skillSrcPath, "SKILL.md");
    const bodyEntry = pathService
      .relative(canonicalPath, bodyPath)
      .split(pathService.sep)
      .join("/");
    const validate = (root: string, observedText?: WalkedFileText) =>
      validateAxmSkillCandidate({
        ref,
        packageRoot: root,
        skillSourcePath: pathService.dirname(pathService.join(root, bodyEntry)),
        ...(observedText === undefined ? {} : { observedText }),
      }).pipe(Effect.asVoid);
    const acquired = yield* acquireCanonicalForRef({
      validationFiles: ["skill.json", bodyEntry],
      validate: (root, observedText) =>
        // Reusing a canonical tree never copies its current source. Both selections must still pass.
        (root === canonicalPath && pathService.resolve(packageRoot) !== pathService.resolve(root)
          ? validate(packageRoot)
          : Effect.void
        ).pipe(Effect.andThen(validate(root, observedText))),
      publicationReadback: { bytes: [bodyEntry] },
      ref,
      type: "skill",
      baseDir,
      canonicalPath,
      accepted: reuse.accepted,
      nativeInsertionEligible: reuse.nativeInsertionEligible === true,
      force: reuse.force,
      copyFailure: {
        code: "internal",
        detail: (target) => `Failed to copy skill files to ${target}`,
      },
      external: { reuse: true },
    }).pipe(
      // A source that cannot be copied still reports the original compatibility refusal.
      Effect.tapErrorTag("PackageCopyFailed", () => validate(packageRoot)),
    );
    const body = acquired.publishedFiles?.get(bodyEntry);
    const materialized: MaterializedSkillCanonical = {
      skillSrcPath,
      treeIntegrity: acquired.treeIntegrity,
      ...(body === undefined ? {} : { publishedFiles: new Map([["SKILL.md", body]]) }),
    };
    return { materialized, skillMd: publishedSkillBody(bodyPath, body) };
  });

const materializeRegistry = (
  ref: Extract<SkillExtensionRef, { refType: "registry" }>,
  sanitizedName: string,
  baseDir: string,
  layout: WorkspaceLayout,
  reuse: CanonicalReuseContext,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const pathService = yield* Path.Path;
      const source: SkillPathSource = ref;
      const { canonicalPath, skillSrcPath } = computeSkillPathsForLayout(
        pathService.join,
        layout,
        source,
        sanitizedName,
      );
      yield* validatePathSafety(pathService, baseDir, canonicalPath);

      // The SKILL.md read the latest validation made. Only a reused tree's
      // validation, acquisition's last step before it returns, reads the
      // canonical bytes the caller goes on to name the skill from.
      let validatedSkillMd: ValidatedSkillMd | undefined;
      // Every reuse of the canonical tree runs this validation on canonicalPath
      // before returning, and every fetch runs it on the staged bytes.
      const acquired = yield* acquireCanonicalForRef({
        ref,
        type: "skill",
        baseDir,
        canonicalPath,
        accepted: reuse.accepted,
        nativeInsertionEligible: reuse.nativeInsertionEligible === true,
        force: reuse.force,
        copyFailure: {
          code: "internal",
          detail: (target) => `Failed to copy skill files to ${target}`,
        },
        validationFiles: ["skill.json", "src/SKILL.md"],
        publicationReadback: { bytes: ["skill.json", "src/SKILL.md"] },
        validate: (stagingPath, observedText) =>
          validateAxmSkillCandidateReadingSkillMd({
            ...(observedText === undefined ? {} : { observedText }),
            ref,
            packageRoot: stagingPath,
            skillSourcePath: pathService.join(stagingPath, "src"),
          }).pipe(
            Effect.tap(({ skillMd }) =>
              Effect.sync(() => {
                validatedSkillMd = skillMd;
              }),
            ),
            Effect.asVoid,
          ),
      });
      const materialized: MaterializedSkillCanonical = {
        skillSrcPath,
        treeIntegrity: acquired.treeIntegrity,
        ...(acquired.publishedFiles === undefined
          ? {}
          : { publishedFiles: acquired.publishedFiles }),
      };
      const body = acquired.publishedFiles?.get("src/SKILL.md");
      return {
        materialized,
        skillMd: acquired.reused
          ? Option.fromUndefinedOr(validatedSkillMd)
          : publishedSkillBody(pathService.join(skillSrcPath, "SKILL.md"), body),
      };
    }),
  );

const materializeWorkspace = (ref: WorkspaceSkillRef, baseDir: string) =>
  Effect.gen(function* () {
    const pathService = yield* Path.Path;
    yield* validatePathSafety(pathService, baseDir, ref.location);
    const skillSourcePath = pathService.join(ref.location, "src");
    const { skillMd } = yield* validateAxmSkillCandidateReadingSkillMd({
      ref,
      packageRoot: ref.location,
      skillSourcePath,
    });
    const materialized: MaterializedSkillCanonical = { skillSrcPath: skillSourcePath };
    return { materialized, skillMd: Option.some(skillMd) };
  });

/** Reuse inputs sourced from the caller's operation context and lockfile. */
export type CanonicalReuseContext = {
  readonly force: boolean;
  readonly nativeInsertionEligible?: boolean;
  /** The accepted resolution the canonical tree may be kept for. */
  readonly accepted: Option.Option<SkillLockEntry>;
};

interface MaterializedSkillCanonical {
  readonly publishedFiles?: ReadonlyMap<string, Uint8Array>;
  readonly skillSrcPath: string;
  readonly treeIntegrity?: TreeIntegrity;
}

/** The SKILL.md a compatibility check read, and what that read returned. */
type ValidatedSkillMd = Effect.Success<
  ReturnType<typeof validateAxmSkillCandidateReadingSkillMd>
>["skillMd"];

const publishedSkillBody = (
  path: string,
  bytes: Uint8Array | undefined,
): Option.Option<ValidatedSkillMd> =>
  bytes === undefined
    ? Option.none()
    : Option.some({ path, outcome: Result.succeed(new TextDecoder().decode(bytes)) });

const defaultReuse = { force: false, accepted: Option.none<SkillLockEntry>() };

/**
 * Materialize the canonical tree, with the SKILL.md read its compatibility
 * check made when nothing is written after that check: an authored package's
 * own source, a reused Registry tree, or the newly published bytes read back by its journal.
 */
export const materializeSkillCanonicalReadingSkillMd = (args: {
  readonly ref: SkillExtensionRef;
  readonly sanitizedName: string;
  readonly baseDir: string;
  readonly layout: WorkspaceLayout;
  readonly reuse?: CanonicalReuseContext;
}) => {
  switch (args.ref.refType) {
    case "http":
    case "git-hosted":
    case "local":
      return materializeFromDisk(
        args.ref,
        args.sanitizedName,
        args.baseDir,
        args.layout,
        args.reuse ?? defaultReuse,
      );
    case "registry":
      return materializeRegistry(
        args.ref,
        args.sanitizedName,
        args.baseDir,
        args.layout,
        args.reuse ?? defaultReuse,
      );
    case "workspace":
      return materializeWorkspace(args.ref, args.baseDir);
  }
};

export const materializeSkillCanonical = (
  args: Parameters<typeof materializeSkillCanonicalReadingSkillMd>[0],
) =>
  materializeSkillCanonicalReadingSkillMd(args).pipe(
    Effect.map(({ materialized }) => materialized),
  );

const unsupportedSymlink = (cause: unknown): boolean => {
  if (!(cause instanceof PlatformError)) return false;
  const original = "cause" in cause.reason ? cause.reason.cause : undefined;
  return (
    typeof original === "object" &&
    original !== null &&
    "code" in original &&
    (original.code === "ENOSYS" ||
      original.code === "ENOTSUP" ||
      original.code === "EOPNOTSUPP" ||
      (original.code === "EPERM" && process.platform === "win32"))
  );
};

/** Join a still-running read for projections of the same Skill. A completed
 * resolution and a different native port both require their own inspection. */
export const skillPlacementSource = (
  canonicalSkillSrcPath: string,
  targetCount: number,
  nativeRoots: readonly string[],
): Effect.Effect<
  Pick<SkillAgentArtifactArgs, "canonicalSkillSrcPath" | "readNativeEntry">,
  never,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    if (targetCount < 2) return { canonicalSkillSrcPath };
    const readNativeEntry = yield* concurrentNativeEntryReads([
      canonicalSkillSrcPath,
      ...nativeRoots,
    ]);
    return { canonicalSkillSrcPath, readNativeEntry };
  });

interface SkillAgentArtifactArgs {
  readonly canonicalSkillSrcPath: string;
  /** Concurrent projections of this source may join its currently running inspection. */
  readonly readNativeEntry?: ConcurrentNativeEntryReader | undefined;
  readonly requiresPackageContext?: boolean;
  readonly previousCanonicalSkillSrcPaths?: ReadonlyArray<string>;
  readonly targetDir: string;
  readonly sanitizedName: string;
  readonly baseDir: string;
  readonly nativeRoots: ReadonlyArray<string>;
  readonly nativeInsertionEligible: boolean;
}

/**
 * Read-only ownership checks shared by preview and the writer.
 *
 * `observed` is what an earlier inspection of the same read-only caller
 * resolved for the same native roots and canonical source, with nothing
 * written since; the writer never passes it, so its inspection resolves live.
 */
export const inspectSkillAgentArtifact = (
  args: SkillAgentArtifactArgs,
  observed?: {
    readonly rootResolutions: Effect.Success<
      ReturnType<typeof assertNativeMutationWithinRoots>
    >["rootResolutions"];
    readonly sourceAddress: NativeEntryAddress;
  },
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const agentSkillPath = path.join(args.targetDir, args.sanitizedName);
    const selected = yield* assertNativeMutationWithinRoots(
      args.nativeRoots,
      agentSkillPath,
      "entry",
      args.baseDir,
      undefined,
      observed?.rootResolutions ?? args.readNativeEntry,
    );
    const { address, rootResolutions } = selected;
    const immediatePath =
      address.kind === "symlink" && address.linkTarget !== undefined
        ? path.resolve(path.dirname(address.entryPath), address.linkTarget)
        : undefined;
    const canonical = path.resolve(args.canonicalSkillSrcPath);
    const readSource = (
      args.readNativeEntry
        ? Effect.map(args.readNativeEntry(canonical), (found) => found.address)
        : resolveNativeEntry(canonical)
    ).pipe(Effect.withSpan("axm.skill.inspect-proposed-source"));
    const immediate =
      immediatePath === undefined
        ? undefined
        : yield* immediatePath === canonical ? readSource : resolveNativeEntry(immediatePath);
    // Resolve the selected source once. Its entry identity and physical path are
    // both needed if ownership permits this output to be written.
    const sourceAddress =
      observed?.sourceAddress ??
      (immediatePath === canonical ? immediate : undefined) ??
      (yield* readSource);
    const source = sourceAddress.referentPath ?? (yield* resolveNativeReferent(canonical));
    // An authored source already occupies this physical entry. Never copy it onto itself.
    if (address.entryPath === source)
      return {
        address,
        source,
        sourceAddress,
        rootResolutions,
        state: "current" as const,
        ownedPreviousLink: false,
      };
    let ownedPreviousLink = false;
    const wasPreviousSource = (target: string) =>
      Effect.gen(function* () {
        for (const previous of new Set(args.previousCanonicalSkillSrcPaths)) {
          const selected =
            path.resolve(previous) === canonical ? source : yield* resolveNativeReferent(previous);
          if (selected === target) return true;
        }
        return false;
      });
    if (immediate !== undefined) {
      if (immediate.entryPath === source && immediate.kind !== "symlink")
        return {
          address,
          source,
          sourceAddress,
          rootResolutions,
          state: "current" as const,
          ownedPreviousLink: false,
        };
      ownedPreviousLink =
        immediate.kind !== "symlink" && (yield* wasPreviousSource(immediate.entryPath));
    }
    // The admission just resolved this entry; only other paths were read since.
    if (!args.requiresPackageContext && (yield* copiedDirectoryIsCurrentAt(address, source)))
      return {
        address,
        source,
        sourceAddress,
        rootResolutions,
        state: "current" as const,
        ownedPreviousLink: false,
      };
    if (address.kind !== "absent" && !ownedPreviousLink) {
      // Only a directory can carry a copy receipt; its ownership read resolves it live.
      const receipt =
        address.kind === "directory"
          ? yield* readCopiedDirectory(address.entryPath)
          : yield* readCopiedDirectoryAt(address);
      if (
        Option.isNone(receipt) ||
        (receipt.value.source !== source && !(yield* wasPreviousSource(receipt.value.source)))
      ) {
        return yield* new SkillMaterializationFailed({
          detail: `Preserved unowned skill artifact at ${agentSkillPath}${address.referentPath === undefined ? "" : ` (resolved target: ${address.referentPath})`}. No accepted source link or copy receipt proves ownership. Preserve the target content, then have its owner move this entry outside agent skill discovery directories without deleting its target. Review every other link to that target before retrying installation${args.sanitizedName === "axm" ? " with axm skills install @agentxm/skills/axm --bundled --preview (add --user for user scope)" : ""}. --replace-unrecorded does not authorize replacing this unowned artifact.`,
          cause: undefined,
        });
      }
      // Only pure comparisons separate the ownership read from the replacement check.
      if (!(yield* copiedDirectoryCanReplaceWith(address.entryPath, receipt.value)))
        return yield* new SkillMaterializationFailed({
          detail: `Preserved modified copied skill at ${agentSkillPath}`,
          cause: undefined,
        });
    }
    const physicalSource =
      sourceAddress.kind === "symlink" ? yield* resolveNativeEntry(source) : sourceAddress;
    yield* assertResolvedNoPhysicalOverlap(address.entryPath, physicalSource, address);
    const destination: ObservedNativeEntry = selected;
    return {
      selected: destination,
      address,
      source,
      sourceAddress,
      rootResolutions,
      state: "ready" as const,
      ownedPreviousLink,
    };
  });

export const ensureSkillAgentArtifact = (args: SkillAgentArtifactArgs) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const authority = yield* NativeWriteAuthority;
    const agentSkillPath = path.join(args.targetDir, args.sanitizedName);
    const inspection = yield* inspectSkillAgentArtifact(args);
    if (inspection.state === "current") return "unchanged" as const;
    const { selected, address, source, ownedPreviousLink } = inspection;
    let destination: ObservedNativeEntry = selected;
    if (address.kind !== "absent" && !ownedPreviousLink) {
      // A copied projection is updated only through its bounded receipt, never recursive deletion.
      yield* protectWorkspacePath(address.entryPath);
      yield* retireCopiedDirectory(address.entryPath);
      yield* recordFootprint({ path: address.entryPath, change: "modified" });
      destination = yield* resolveObservedNativeEntry(address.entryPath);
      if (destination.address.kind !== "absent") {
        return yield* new SkillMaterializationFailed({
          detail: `Preserved modified copied skill at ${agentSkillPath}`,
          cause: undefined,
        });
      }
    }
    const parentTarget = {
      path: address.entryPath,
      unit: JSON.stringify(["skill-parent-directories", address.entryPath]),
    };
    const recordDirectories = yield* prepareNativeParentDirectories(authority, {
      ...parentTarget,
      eligible: args.nativeInsertionEligible,
    });
    yield* createSymlink({ target: source, link: destination }).pipe(
      Effect.withSpan("axm.skill.publish-selected-link"),
      Effect.catchTag("SymlinkCreationError", (error) =>
        Effect.gen(function* () {
          if (error.step !== "symlink" || !unsupportedSymlink(error.cause)) return yield* error;
          if (args.requiresPackageContext)
            return yield* new SkillActivationUnsupported({
              detail: `Skill ${args.sanitizedName} requires directory-link support to retain its package context at ${agentSkillPath}; enable directory links or select a supported filesystem`,
            });
          yield* Effect.scoped(
            Effect.gen(function* () {
              const fs = yield* FileSystem.FileSystem;
              const temporary = yield* fs.makeTempDirectoryScoped({
                directory: path.dirname(address.entryPath),
                prefix: ".axm-skill-copy-",
              });
              const staged = path.join(temporary, "entry");
              yield* fs.makeDirectory(staged);
              yield* copyExtensionDirectory(source, staged);
              const receipt = yield* captureCopiedDirectory(staged, source);
              if (Option.isNone(receipt))
                return yield* new SkillMaterializationFailed({
                  detail: `Filesystem cannot establish ownership for a copied skill at ${agentSkillPath}`,
                  cause: undefined,
                });
              const current = yield* resolveNativeEntry(address.entryPath);
              if (current.kind !== "absent")
                return yield* new SkillMaterializationFailed({
                  detail: `Skill target changed before copied publication: ${agentSkillPath}`,
                  cause: undefined,
                });
              const receiptTarget = yield* copiedDirectoryReceiptPath(address.entryPath);
              yield* assertNativeMutationWithinRoots(
                args.nativeRoots,
                receiptTarget,
                "entry",
                args.baseDir,
              );
              if ((yield* resolveNativeEntry(receiptTarget)).kind !== "absent")
                return yield* new NativeLocationError({
                  target: receiptTarget,
                  reason: "workspace-conflict",
                });
              yield* protectWorkspacePath(receiptTarget);
              yield* protectWorkspacePath(address.entryPath);
              yield* fs.rename(yield* copiedDirectoryReceiptPath(staged), receiptTarget);
              yield* recordFootprint({ path: receiptTarget, change: "created" });
              yield* fs.rename(staged, address.entryPath);
              yield* recordFootprint({ path: address.entryPath, change: "created" });
            }),
          );
        }),
      ),
    );
    yield* recordDirectories;
    return address.kind === "absent" ? ("created" as const) : ("updated" as const);
  }).pipe(
    Effect.mapError((cause) =>
      cause instanceof SkillMaterializationFailed || cause instanceof SkillActivationUnsupported
        ? cause
        : new SkillMaterializationFailed({
            detail: `Failed to materialize skill artifact at ${args.targetDir}`,
            cause,
          }),
    ),
  );

interface SkillAgentArtifactRemoval {
  readonly targetDir: string;
  readonly sanitizedName: string;
  readonly canonicalSkillSrcPath?: string;
  readonly baseDir: string;
  readonly nativeRoots: ReadonlyArray<string>;
}

const asRemovalFailure =
  (targetDir: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.mapError(
        (cause) =>
          new SkillMaterializationFailed({
            detail: `Failed to remove skill artifact at ${targetDir}`,
            cause,
          }),
      ),
    );

/** The parent-directory unit a projected entry's created directories were recorded under. */
const parentDirectoriesTarget = (entryPath: string) => ({
  path: entryPath,
  unit: JSON.stringify(["skill-parent-directories", entryPath]),
});

/** Retire a copied entry whose receipt this removal just proved owned. */
const retireOwnedCopy = (entryPath: string) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    yield* protectWorkspacePath(entryPath);
    if (yield* retireCopiedDirectory(entryPath))
      yield* recordFootprint({ path: entryPath, change: "modified" });
    yield* authority.retireCreatedDirectories(parentDirectoriesTarget(entryPath));
  });

/** Give the transaction the exact link whose immediate target proved ownership. */
const retireOwnedLink = (selected: ObservedNativeEntry) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    const { address } = selected;
    yield* retireWorkspacePath(selected, {
      emptyOnly: false,
      selected: { fs: yield* FileSystem.FileSystem, path: yield* Path.Path, address },
    });
    yield* authority.retireCreatedDirectories(parentDirectoriesTarget(address.entryPath));
  });

const removeOwnedSkillAgentArtifact = (args: SkillAgentArtifactRemoval) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const target = path.join(args.targetDir, args.sanitizedName);
    const selected = yield* assertNativeMutationWithinRoots(
      args.nativeRoots,
      target,
      "entry",
      args.baseDir,
    );
    const { address } = selected;
    yield* NativeWriteAuthority;
    if (address.kind === "absent") return;
    if (address.kind === "directory") {
      const receipt = yield* readCopiedDirectory(address.entryPath);
      if (
        Option.isNone(receipt) ||
        args.canonicalSkillSrcPath === undefined ||
        receipt.value.source !== (yield* resolveNativeReferent(args.canonicalSkillSrcPath))
      )
        return;
      return yield* retireOwnedCopy(address.entryPath);
    }
    if (
      args.canonicalSkillSrcPath === undefined ||
      address.kind !== "symlink" ||
      address.linkTarget === undefined
    )
      return;
    const source = yield* resolveNativeReferent(args.canonicalSkillSrcPath);
    const immediate = yield* resolveNativeEntry(
      path.resolve(path.dirname(address.entryPath), address.linkTarget),
    );
    if (immediate.entryPath !== source || immediate.kind === "symlink") return;
    yield* retireOwnedLink(selected);
  });

export const removeSkillAgentArtifact = (args: SkillAgentArtifactRemoval) =>
  removeOwnedSkillAgentArtifact(args).pipe(asRemovalFailure(args.targetDir));

/**
 * The removal `removeSkillAgentArtifact` makes for each candidate source in
 * order. Until one of them proves ownership and writes, the entry's admission,
 * its copy receipt's source and its link's immediate target are what the first
 * attempt resolved; each source is still resolved, in order. Every source
 * after a write is removed afresh.
 */
export const removeSkillAgentArtifactForSources = (args: {
  readonly targetDir: string;
  readonly sanitizedName: string;
  readonly canonicalSkillSrcPaths: ReadonlyArray<string>;
  readonly baseDir: string;
  readonly nativeRoots: ReadonlyArray<string>;
}) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const sources = args.canonicalSkillSrcPaths;
    if (sources.length === 0) return;
    const single = (canonicalSkillSrcPath: string) => ({
      targetDir: args.targetDir,
      sanitizedName: args.sanitizedName,
      canonicalSkillSrcPath,
      baseDir: args.baseDir,
      nativeRoots: args.nativeRoots,
    });
    const afterWrite = (owner: number) =>
      Effect.forEach(
        sources.slice(owner + 1),
        (source) => removeOwnedSkillAgentArtifact(single(source)),
        { discard: true },
      );
    const target = path.join(args.targetDir, args.sanitizedName);
    const selected = yield* assertNativeMutationWithinRoots(
      args.nativeRoots,
      target,
      "entry",
      args.baseDir,
    );
    const { address } = selected;
    yield* NativeWriteAuthority;
    if (address.kind === "absent") return;
    if (address.kind === "directory") {
      const receipt = yield* readCopiedDirectory(address.entryPath);
      if (Option.isNone(receipt)) return;
      const owner = receipt.value.source;
      for (const [index, source] of sources.entries()) {
        if (owner !== (yield* resolveNativeReferent(source))) continue;
        yield* retireOwnedCopy(address.entryPath);
        return yield* afterWrite(index);
      }
      return;
    }
    const linkTarget = address.linkTarget;
    if (address.kind !== "symlink" || linkTarget === undefined) return;
    let immediate: NativeEntryAddress | undefined;
    for (const [index, source] of sources.entries()) {
      const referent = yield* resolveNativeReferent(source);
      immediate ??= yield* resolveNativeEntry(
        path.resolve(path.dirname(address.entryPath), linkTarget),
      );
      if (immediate.entryPath !== referent || immediate.kind === "symlink") continue;
      yield* retireOwnedLink(selected);
      return yield* afterWrite(index);
    }
  }).pipe(asRemovalFailure(args.targetDir));
