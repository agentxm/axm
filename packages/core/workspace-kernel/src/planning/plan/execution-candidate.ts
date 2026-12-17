import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import * as crypto from "node:crypto";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import { isNotFound } from "@agentxm/host-primitives";
import { currentWorkspaceReadPhase } from "../../workspace-state/index.js";

import {
  CandidateFingerprintFailed,
  StaleExecutionCandidate,
  type Plan,
  type ConfiguredAgentOperation,
} from "../../operations/index.js";

/** The exact physical inputs observed under one workspace root. */
export interface ExecutionMaterials {
  readonly baseDir: string;
  readonly materialPaths: ReadonlyArray<string>;
  readonly materialFingerprint: string;
}

type MaterialSelection = Pick<Plan<unknown, unknown>, "name" | "materialPaths"> &
  Partial<Pick<Plan<unknown, unknown>, "jobs">>;

type WorkspacePaths = {
  readonly settingsPath: string;
  readonly lockPath: string;
  readonly baseDir: string;
};

export interface ExecutionCandidate<
  Requirements = never,
  Output = never,
> extends ExecutionMaterials {
  readonly id: string;
  readonly plan: Plan<Requirements, Output>;
  /** Digest of non-file observations that the resolving use case revalidates. */
  readonly observedInputFingerprint?: string;
  /**
   * Configured-agent operations whose outcomes the candidate projected into
   * its steps and verifies after apply.
   */
  readonly configuredAgentOperations: ReadonlyArray<ConfiguredAgentOperation>;
}

const collectArtifactPaths = (plan: MaterialSelection): ReadonlyArray<string> =>
  (plan.jobs ?? []).flatMap((job) =>
    job.steps.flatMap((step) => {
      if (step.settled || step.artifact === undefined) return step.materialPaths ?? [];
      return [
        ...(step.materialPaths ?? []),
        step.artifact.path,
        ...(step.artifact.targets ?? []).map((target) => target.path),
        ...(step.artifact.references ?? []).map((reference) => reference.path),
        ...(step.artifact.managedRegions ?? []).map((region) => region.path),
        ...(step.artifact.nativeLocations ?? []).flatMap((unit) => [
          unit.address.path,
          ...unit.aliases,
        ]),
      ];
    }),
  );

export const resolveMaterialPaths = (
  plan: MaterialSelection,
  settingsPath: string,
  lockPath: string,
  baseDir: string,
  path: Path.Path,
): ReadonlyArray<string> =>
  Array.from(
    new Set(
      [settingsPath, lockPath, ...(plan.materialPaths ?? []), ...collectArtifactPaths(plan)].map(
        (candidate) => path.resolve(baseDir, candidate),
      ),
    ),
  ).sort();

/** A composite admits every child's material. Only an external review has a previous digest to confirm. */
export interface ChildPlanMaterials {
  readonly baseDir: string;
  readonly materialPaths: ReadonlyArray<string>;
  readonly materialFingerprint?: string;
}

type FingerprintParts = ReadonlyArray<Uint8Array | string>;

const fingerprintPath = (
  target: string,
  label: string,
  fs: FileSystem.FileSystem,
  path: Path.Path,
  overlaps: ReadonlyMap<string, FileSystem.FileSystem>,
  retained: Map<string, FingerprintParts>,
  metadataFor: (target: string, port: FileSystem.FileSystem) => FileSystem.FileSystem,
): Effect.Effect<FingerprintParts, CandidateFingerprintFailed> => {
  const selected = overlaps.get(target) === fs;
  const existing = selected ? retained.get(target) : undefined;
  if (existing !== undefined) return Effect.succeed(existing);
  return Effect.gen(function* () {
    const metadata = metadataFor(target, fs);
    const observed = yield* metadata.lstat(target).pipe(Effect.result);
    if (Result.isFailure(observed)) {
      if (isNotFound(observed.failure)) return [label, "absent"];
      return yield* observed.failure;
    }
    const info = observed.success;
    if (info.type === "SymbolicLink") return [label, "symlink", yield* metadata.readLink(target)];
    if (info.type === "File")
      return [label, "file", String(info.mode & 0o111), yield* fs.readFile(target)];
    if (info.type !== "Directory") return [label, info.type];

    const entries = [...(yield* fs.readDirectory(target))].sort();
    const parts: Array<Uint8Array | string> = [label, "directory"];
    for (const entry of entries) {
      const absolute = path.join(target, entry);
      parts.push(
        ...(yield* fingerprintPath(
          absolute,
          path.join(label, entry),
          fs,
          path,
          overlaps,
          retained,
          metadataFor,
        )),
      );
    }
    return parts;
  }).pipe(
    Effect.map((parts) => {
      if (selected) retained.set(target, parts);
      return parts;
    }),
    Effect.mapError((cause) => new CandidateFingerprintFailed({ target, cause })),
  );
};

// Materials hash under their base-relative names: candidate identity is a
// property of workspace content, not of where the workspace sits on disk.
const fingerprintMaterials = (
  materialPaths: ReadonlyArray<string>,
  baseDir: string,
  fileSystemFor: (target: string) => FileSystem.FileSystem,
  path: Path.Path,
  namedMetadata?: FileSystem.FileSystem,
  reviewed: ReadonlyArray<{
    readonly targets: ReadonlySet<string>;
    readonly hash: crypto.Hash;
  }> = [],
): Effect.Effect<string, CandidateFingerprintFailed> =>
  Effect.gen(function* () {
    const hash = crypto.createHash("sha256");
    let bytes = 0;
    let partsHashed = 0;
    // A plan can name a package tree and also one of its contained source trees or files.
    // Retain only those explicit overlaps, and only through the very same material source.
    const selected = new Map(
      materialPaths.map((target) => [target, fileSystemFor(target)] as const),
    );
    const overlaps = new Map<string, FileSystem.FileSystem>();
    for (const [target, source] of selected) {
      let ancestor = path.dirname(target);
      while (ancestor !== target) {
        if (selected.get(ancestor) === source) {
          overlaps.set(target, source);
          break;
        }
        const parent = path.dirname(ancestor);
        if (parent === ancestor) break;
        ancestor = parent;
      }
    }
    // Only explicitly named entries contribute metadata to another verifier. The
    // contents and descendants of unshared material trees remain streaming.
    const metadataFor = (target: string, port: FileSystem.FileSystem) =>
      namedMetadata !== undefined && selected.has(target) ? namedMetadata : port;
    const retained = new Map<string, FingerprintParts>();
    return yield* Effect.gen(function* () {
      for (const target of materialPaths) {
        const parts = yield* fingerprintPath(
          target,
          path.relative(baseDir, target),
          fileSystemFor(target),
          path,
          overlaps,
          retained,
          metadataFor,
        );
        retained.delete(target);
        const hashes = [
          hash,
          ...reviewed.filter(({ targets }) => targets.has(target)).map((review) => review.hash),
        ];
        for (const part of parts) {
          const size = typeof part === "string" ? Buffer.byteLength(part) : part.byteLength;
          const frame = `${size}\0`;
          for (const digest of hashes) digest.update(frame).update(part).update("\0");
          bytes += Buffer.byteLength(frame) + size + 1;
          partsHashed++;
        }
      }
      return hash.digest("hex");
    }).pipe(
      Effect.ensuring(
        Effect.suspend(() =>
          annotateWork({
            "axm.work.bytes": bytes,
            "axm.work.count": partsHashed,
          }),
        ),
      ),
    );
  }).pipe(withWork("axm.hash.execution-materials"));

// Absolute paths inside plan metadata relativize before hashing: candidate
// identity is a property of workspace content, not of where it sits on disk.
const planIdentity = (plan: Plan<unknown, unknown>, baseDir: string, path: Path.Path): string => {
  return JSON.stringify(
    {
      name: plan.name,
      jobs: plan.jobs.map((job) => ({
        concurrency: job.concurrency,
        executionPolicy: job.executionPolicy,
        steps: job.steps.map((step) => ({
          key: step.key,
          dependsOn: step.dependsOn,
          materialPaths: step.materialPaths,
          label: step.label,
          readiness: step.readiness,
          proposal: step.proposal,
          settled: step.settled,
          artifact: step.artifact,
          registryLifecycle: step.registryLifecycle,
        })),
      })),
      preconditions: plan.preconditions,
      riskConditions: plan.riskConditions,
      releaseAge: plan.releaseAge,
    },
    (key, value: unknown) => {
      if (key === "evaluatedAt") return undefined;
      return typeof value === "string" && path.isAbsolute(value)
        ? path.relative(baseDir, value)
        : value;
    },
  );
};

/** A review or domain preflight only needs material. A candidate also commits to a plan. */
export const captureExecutionMaterials = (
  plan: MaterialSelection,
  paths: WorkspacePaths,
  children: ReadonlyArray<ChildPlanMaterials> = [],
): Effect.Effect<
  ExecutionMaterials,
  CandidateFingerprintFailed | StaleExecutionCandidate,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const basePaths = resolveMaterialPaths(
      plan,
      paths.settingsPath,
      paths.lockPath,
      paths.baseDir,
      path,
    );
    const materialPaths =
      children.length === 0
        ? basePaths
        : [...new Set([...basePaths, ...children.flatMap((child) => child.materialPaths)])].sort();
    const reviewed = children.flatMap((child) =>
      child.materialFingerprint === undefined
        ? []
        : [
            {
              targets: new Set(child.materialPaths),
              expected: child.materialFingerprint,
              hash: crypto.createHash("sha256"),
            },
          ],
    );
    if (children.some((child) => child.baseDir !== paths.baseDir))
      return yield* new StaleExecutionCandidate({ candidate: plan.name });
    const materialFingerprint = yield* fingerprintMaterials(
      materialPaths,
      paths.baseDir,
      () => fs,
      path,
      undefined,
      reviewed,
    );
    yield* Effect.annotateCurrentSpan("axm.candidate.material-inputs", materialFingerprint);
    if (reviewed.some(({ hash, expected }) => hash.digest("hex") !== expected))
      return yield* new StaleExecutionCandidate({ candidate: plan.name });
    return { materialPaths, materialFingerprint, baseDir: paths.baseDir };
  });

export const makeExecutionCandidate = <Requirements, Output>(
  plan: Plan<Requirements, Output>,
  paths: WorkspacePaths & { readonly observedInputFingerprint?: string },
  configuredAgentOperations: ReadonlyArray<ConfiguredAgentOperation> = [],
  children: ReadonlyArray<ChildPlanMaterials> = [],
  reviewedFingerprint?: string,
): Effect.Effect<
  ExecutionCandidate<Requirements, Output>,
  CandidateFingerprintFailed | StaleExecutionCandidate,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const materials = yield* captureExecutionMaterials(plan, paths, children);
    if (reviewedFingerprint !== undefined && materials.materialFingerprint !== reviewedFingerprint)
      return yield* new StaleExecutionCandidate({ candidate: plan.name });
    const path = yield* Path.Path;
    const serialized = planIdentity(plan, paths.baseDir, path);
    const id = yield* Effect.gen(function* () {
      const observed = paths.observedInputFingerprint;
      const digest = yield* Effect.sync(() => {
        const identity = crypto
          .createHash("sha256")
          .update(serialized)
          .update("\0")
          .update(materials.materialFingerprint);
        if (observed !== undefined) identity.update("\0observed-input\0").update(observed);
        return identity.digest("hex");
      });
      yield* annotateWork({
        "axm.work.count": 1,
        "axm.work.bytes":
          Buffer.byteLength(serialized) +
          1 +
          Buffer.byteLength(materials.materialFingerprint) +
          (observed === undefined
            ? 0
            : Buffer.byteLength("\0observed-input\0") + Buffer.byteLength(observed)),
      });
      return digest;
    }).pipe(withWork("axm.hash.execution-candidate"));
    return {
      id,
      plan,
      ...materials,
      ...(paths.observedInputFingerprint === undefined
        ? {}
        : { observedInputFingerprint: paths.observedInputFingerprint }),
      configuredAgentOperations,
    };
  });

/**
 * Recompute the candidate's material fingerprint. With `routing`, each
 * top-level material in `sharedPaths` is observed through the ambient file
 * system and every other one through `unshared`; a directory material is read
 * entirely through the file system of its top-level entry.
 */
export const isExecutionCandidateFresh = (
  candidate: ExecutionMaterials,
  routing?: {
    readonly sharedPaths: ReadonlySet<string>;
    readonly unshared: FileSystem.FileSystem;
  },
): Effect.Effect<boolean, CandidateFingerprintFailed, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const phase = yield* currentWorkspaceReadPhase;
    const namedMetadata =
      routing &&
      phase?.isActive() &&
      phase.fileSystem === fs &&
      phase.sourceFileSystem === routing.unshared
        ? fs
        : undefined;
    const current = yield* fingerprintMaterials(
      candidate.materialPaths,
      candidate.baseDir,
      routing === undefined
        ? () => fs
        : (target) => (routing.sharedPaths.has(target) ? fs : routing.unshared),
      path,
      namedMetadata,
    );
    return current === candidate.materialFingerprint;
  });
