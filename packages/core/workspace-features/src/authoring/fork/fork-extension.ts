import {
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
} from "@agentxm/workspace-kernel/planning";
/**
 * Forking a managed AXM extension into workspace authorship.
 *
 * A fork reads one extension out of a source the person named, rewrites its
 * identity to the target the workspace will author, and publishes it as a new
 * canonical package. The source is never touched, and the fork starts at its
 * own initial version rather than inheriting the original's.
 *
 * `prepare` settles every decision and stages the rewritten package into a
 * scoped temporary directory: which extension the source resolves to, whether
 * the target identity is one this workspace may author, whether the
 * destination is free, and what activation the fork carries. Nothing under
 * the workspace is written. `previewOrApply` resolves the frozen candidate, so
 * a preview and an apply describe one decision — and the staged content is
 * re-hashed before publication, so content that changed between the two
 * refuses rather than lands.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import type { RegistryClientFactory } from "@agentxm/registry-client";

import {
  SkillManager,
  SubagentManager,
  RuleManager,
  HookManager,
  KnowledgeManager,
  McpConnectionManager,
  PackManager,
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type AuthorMaterialization,
} from "@agentxm/workspace-kernel/materialization";
import { materializeAuthoredMcpServer } from "@agentxm/extension-kinds/mcp-connections";
import {
  buildAuthoredExtensionStep,
  type AuthoredExtensionOperationArgs,
  type RecipeRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  extensionTypeFromPlural,
  extensionTypeToPlural,
  formatFqn,
  parseFqn,
  parseSourceQualifiedRegistrySourcePatternParts,
  type ExtensionFqnParts,
  type ExtensionType,
  type FqnInvalidError,
  type Handle,
} from "@agentxm/extension-model/unstable/extensions";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  SourceHostProviders,
  WorkspaceCatalog,
  findExtensionPackagesFromSource,
  inspectExtensionPackage,
  resolveSource,
  type ExtensionPackageFilter,
  type ResolvedExtensionPackage,
  type SourceResolutionFailure,
} from "@agentxm/workspace-kernel/sources";
import {
  operationPresentation,
  type CandidateFingerprintFailed,
  type StaleExecutionCandidate,
  type JobStepArtifact,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import type { CodingAgentRepository } from "@agentxm/workspace-kernel/projection";
import {
  WorkspaceOperations,
  type DesiredStateWriter,
  prepareWorkspaceRead,
  SettingsWriter,
  type AgentOutputStatusProvider,
  computePackageContentHash,
  observePackageContentHash,
  observeWorkspaceExtensionManifest,
  type LockfileReader,
  type LockfileValidationError,
  type PackageContentHashFailed,
  SettingsReader,
  WorkspaceLocation,
  type WorkspaceLockfileReadFailure,
  WorkspaceRecords,
  type WorkspaceSettingsReadFailure,
} from "@agentxm/workspace-kernel/workspace-state";

import { authoredDeclaration, authoredExtensionSelection } from "../authored-declaration.js";
import { authoredNativeArtifact, preflightAuthoredNativeProjection } from "../native-projection.js";
import type { SourceHash } from "@agentxm/extension-model/unstable/sources/source-hash";
import { preflightCreateOnly } from "../create-preflight.js";
import type { AuthoredExtensionError } from "../authored-extension-errors.js";
import { authoringStepFailure, type AuthoringStepFailure } from "../step-failure.js";
import { requireAuthoredOwner, settingsRelativePath } from "../create/authoring-owner.js";
import {
  AuthoringScopeUnsupported,
  type AuthoringOwnerMismatch,
  type AuthoringOwnerRequired,
} from "../create/errors.js";
import { forkExtensionDirectory } from "../fork-extension-directory.js";
import {
  copyExtensionDirectory,
  createCanonicalDirectory,
  recoverCanonicalDirectory,
} from "@agentxm/workspace-kernel/acquisition";
import { authoringRefused } from "../errors.js";
import { INITIAL_EXTENSION_VERSION } from "../initial-version.js";

// -----------------------------------------------------------------------------
// Request
// -----------------------------------------------------------------------------

interface ForkExtensionRequest {
  /** Registry, workspace, local, or Git AXM package source, as typed. */
  readonly source: string;
  /** Owner-qualified identity the fork will carry. */
  readonly target: string;
  /** Source extension identity, when the source holds more than one extension. */
  readonly from: Option.Option<string>;
  /** Materialize the fork immediately instead of leaving it declared and inert. */
  readonly enable: boolean;
}

// -----------------------------------------------------------------------------
// Candidate
// -----------------------------------------------------------------------------

/** What every step in a fork may require when it runs. */
type ForkExtensionRequirements =
  | SubagentManager
  | RuleManager
  | HookManager
  | KnowledgeManager
  | ManagerRequirements
  | RecipeRequirements
  | DesiredStateWriter
  | McpConnectionManager
  | SettingsReader
  | SettingsWriter
  | WorkspaceLocation
  | LockfileReader
  | SettingsReader
  | WorkspaceLocation
  | WorkspaceRecords
  | CodingAgentRepository;

/** A settled fork: every decision is made and nothing under the workspace is written. */
interface ForkExtensionCandidate {
  readonly type: ExtensionType;
  /** Owner-qualified identity of the fork. */
  readonly fqn: string;
  readonly owner: Handle;
  readonly name: string;
  /** Owner-qualified identity of the extension the fork was taken from. */
  readonly sourceFqn: string;
  /** Where the source extension was found, in operator-facing terms. */
  readonly origin: string;
  /** Workspace-relative directory the fork will occupy. */
  readonly authoredPath: string;
  /** Workspace-relative settings file the declaration is written to. */
  readonly settingsPath: string;
  /** Whether the fork is materialized once it is declared. */
  readonly enabled: boolean;
  /** What the fork left out of the source, when it left anything out. */
  readonly notice?: string;
  readonly execution: ExecutionCandidate<ForkExtensionRequirements>;
}

/** Every failure settling a fork can surface before anything is written. */
type ForkExtensionFailure =
  | ExtensionManagerFailure
  | OperationRefused
  | AuthoredExtensionError
  | AuthoringOwnerRequired
  | AuthoringOwnerMismatch
  | AuthoringScopeUnsupported
  | SourceResolutionFailure
  | PackageContentHashFailed
  | LockfileValidationError
  | WorkspaceLockfileReadFailure
  | WorkspaceSettingsReadFailure
  | CandidateFingerprintFailed
  | StaleExecutionCandidate
  | FqnInvalidError;

/** Everything settling a fork reads before it freezes a candidate. */
type PrepareForkExtensionRequirements =
  | WorkspaceOperations
  | ManagerRequirements
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
  | RegistryClientFactory
  | SettingsReader
  | SettingsWriter
  | WorkspaceLocation
  | LockfileReader
  | SettingsReader
  | WorkspaceLocation
  | WorkspaceRecords
  | SkillManager
  | SubagentManager
  | RuleManager
  | HookManager
  | KnowledgeManager
  | McpConnectionManager
  | PackManager
  | SourceHostProviders
  | WorkspaceCatalog
  | AgentOutputStatusProvider;

// -----------------------------------------------------------------------------
// Source selection
// -----------------------------------------------------------------------------

const exactFilter = (fqn: ExtensionFqnParts): ExtensionPackageFilter => ({
  names: [fqn.name],
  owner: Option.some(fqn.owner),
  type: fqn.type,
});

/**
 * Which extensions in the named source the fork will consider.
 *
 * An explicit `--source-extension` identity is decisive. Otherwise a source that already
 * names an owner, type, and name in its own syntax narrows to that extension,
 * and anything else considers every extension the source holds — which is what
 * makes "the source contains more than one" an answerable ambiguity rather
 * than a silent first-match.
 */
const filterForSource = (
  source: string,
  from: Option.Option<string>,
): Effect.Effect<ExtensionPackageFilter, FqnInvalidError> => {
  if (Option.isSome(from)) {
    return Effect.fromResult(parseFqn(from.value)).pipe(Effect.map(exactFilter));
  }
  const registry = parseSourceQualifiedRegistrySourcePatternParts(source);
  if (registry?.type !== undefined && registry.name !== undefined) {
    return Effect.succeed({
      names: [registry.name],
      owner: Option.some(registry.owner),
      type: extensionTypeFromPlural[registry.type],
    });
  }
  return Effect.succeed({ names: [], owner: Option.none(), type: "*" });
};

const selectSourceExtension = (
  candidates: ReadonlyArray<ResolvedExtensionPackage>,
): Effect.Effect<ResolvedExtensionPackage, OperationRefused> => {
  const candidate = candidates[0];
  if (candidate === undefined) {
    return Effect.fail(
      authoringRefused({
        category: "not_found",
        detail:
          "No managed AXM extension was found; use skills import or subagents import for supported unmanaged/native content",
      }),
    );
  }
  if (candidates.length > 1) {
    return Effect.fail(
      authoringRefused({
        category: "validation",
        detail:
          "The source contains multiple AXM extensions; select one with --source-extension <FQN>",
      }),
    );
  }
  return Effect.succeed(candidate);
};

/**
 * Build the fork's publication step with the requirements this use case keeps
 * in `R`, so the workspace state ports and the credential store stay requirements
 * rather than captured values.
 */
const forkStep = <TRef extends ExtensionRef, TFacts>(
  manager: AuthorMaterialization<TRef, TFacts, ExtensionManagerFailure, ManagerRequirements>,
  args: AuthoredExtensionOperationArgs<
    TRef,
    TFacts,
    AuthoringStepFailure,
    ForkExtensionRequirements
  >,
): PlannedJobStep<ForkExtensionRequirements | RecipeRequirements> =>
  buildAuthoredExtensionStep<TRef, TFacts, AuthoringStepFailure, ForkExtensionRequirements>(
    manager,
    args,
  );

/** The plan a fork resolves; it names the operation everywhere the fork is reported. */
export const forkExtensionPlanName = "Fork AXM extension";

// -----------------------------------------------------------------------------
// prepare
// -----------------------------------------------------------------------------

/** Settle a fork and stage its content without writing anything to the workspace. */
const prepareForkExtension: (
  request: ForkExtensionRequest,
) => Effect.Effect<ForkExtensionCandidate, ForkExtensionFailure, PrepareForkExtensionRequirements> =
  Effect.fn("ForkExtension.prepare")(function* (request) {
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    const settings = yield* SettingsReader;
    const settingsWriter = yield* SettingsWriter;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const providers = yield* SourceHostProviders;

    const target = yield* Effect.fromResult(parseFqn(request.target));
    yield* requireAuthoredOwner(target.owner, { subject: "extension", command: "fork" });
    if (layout.scope !== "project") {
      return yield* new AuthoringScopeUnsupported({ subject: "fork", scope: layout.scope });
    }

    const source = yield* resolveSource(request.source);
    const filter = yield* filterForSource(request.source, request.from);
    const candidates =
      source.type === "workspace"
        ? [
            {
              ...(yield* inspectExtensionPackage(
                path.join(layout.authoredRoot(source.extensionType), source.name),
                Option.none(),
                source.extensionType,
              )),
              origin: providers.origin(source),
            },
          ].filter((candidate) =>
            filter.type !== "*" && filter.type !== candidate.identity.type
              ? false
              : filter.names.length > 0 && !filter.names.includes(candidate.identity.name)
                ? false
                : Option.isNone(filter.owner) || filter.owner.value === candidate.identity.owner,
          )
        : yield* findExtensionPackagesFromSource(source, filter);
    const selected = yield* selectSourceExtension(candidates);

    const name = target.name;
    const targetDir = path.join(layout.authoredRoot(target.type), name);
    const authoredPath = path.relative(location.baseDir, targetDir);
    const settingsPath = settingsRelativePath(path, location, layout);
    const fqn = formatFqn(target);

    // Refuse an occupied destination here, so a preview refuses it too; the
    // closure repeats the check under the transaction lock in case the
    // destination is claimed between preview and apply.
    const createOnly = preflightCreateOnly({
      subject: "Fork target",
      name,
      configured: false,
      destinations: [targetDir],
    });
    yield* createOnly;

    const { stagedPackage, stagedManifestText, changelogOmitted, stagedHash } =
      yield* (yield* WorkspaceOperations).stagePackage(
        (directory) =>
          Effect.gen(function* () {
            const stagedPackage = path.join(directory, "package");
            const { manifestText: stagedManifestText, changelogOmitted } =
              yield* forkExtensionDirectory({
                sourceDir: selected.directory,
                targetDir: stagedPackage,
                sourceIdentity: selected.identity,
                target,
              });
            // Hashed only now, so the staged hash, the preview and the apply
            // all describe the package without the source's changelog.
            const stagedHash = yield* observePackageContentHash(stagedPackage);
            return { stagedPackage, stagedManifestText, changelogOmitted, stagedHash };
          }),
        (cause) =>
          authoringRefused({
            category: "internal",
            detail: "Fork staging directory could not be created",
            cause,
          }),
      );

    const declaration = authoredDeclaration({ settings, settingsWriter }, target.type, name);
    const current = yield* declaration.read;
    const enabled = request.enable || Option.getOrElse(current.enabled, () => false);

    // Preparation hands the preflight the hash it just pinned for the same
    // staged package and the manifest text the fork just wrote there, which
    // the preflight decodes as it would the file it reads; under the lock the
    // preflight reads, decodes and hashes the staged package fresh.
    const nativePreflight = (sourceHash?: SourceHash, manifestText?: string) =>
      preflightAuthoredNativeProjection({
        identity: target,
        packageRoot: stagedPackage,
        enabled,
        ...(sourceHash === undefined ? {} : { sourceHash: Effect.succeed(sourceHash) }),
        ...(manifestText === undefined
          ? {}
          : {
              preparedManifest: observeWorkspaceExtensionManifest(stagedPackage, target.type, {
                text: manifestText,
              }).pipe(
                Effect.provideService(FileSystem.FileSystem, fs),
                Effect.provideService(Path.Path, path),
              ),
            }),
      });
    const nativeProjection = yield* nativePreflight(stagedHash, stagedManifestText);

    const artifact: JobStepArtifact = {
      ...nativeProjection,
      path: authoredPath,
      scope: location.scope,
      // A fork starts its own history, regardless of what the source published.
      version: INITIAL_EXTENSION_VERSION,
      change: "created",
      targets: [
        { path: authoredPath, change: "created" },
        { path: settingsPath, change: "created" },
        ...(nativeProjection.targets ?? []),
      ],
    };
    const sourceFqn = `${selected.identity.owner}/${extensionTypeToPlural[selected.identity.type]}/${selected.identity.name}`;
    const authoredTarget = authoredExtensionSelection({
      owner: target.owner,
      name,
      root: targetDir,
    });
    const common = {
      toStepFailure: authoringStepFailure,
      location: targetDir,

      label: `Fork ${sourceFqn} -> ${fqn}`,
      message: `Forked ${fqn}`,
      enabled,
      nativeInsertionEligible: false,
      allowConfiguredSourceTransition: true,
      markAuthored: declaration.declare({ enabled, mcpPreferences: current.mcpPreferences }),

      plannedArtifact: artifact,
      buildArtifact: ({ change }: { readonly change: "created" | "updated" | "unchanged" }) =>
        authoredNativeArtifact({ type: target.type, artifact, change, projected: enabled }),
      preflight: Effect.gen(function* () {
        yield* nativePreflight();
        yield* recoverCanonicalDirectory({ baseDir: location.baseDir, canonicalPath: targetDir });
        yield* createOnly;
      }),
      scaffold: createCanonicalDirectory<AuthoringStepFailure, FileSystem.FileSystem | Path.Path>({
        baseDir: location.baseDir,
        canonicalPath: targetDir,
        subject: "Fork target",
        populate: (publicationPath) =>
          copyExtensionDirectory(stagedPackage, publicationPath).pipe(
            Effect.mapError((cause) =>
              authoringRefused({
                category: "internal",
                detail: `Prepared fork could not be staged for ${authoredPath}`,
                cause,
              }),
            ),
          ),
        validate: (publicationPath) =>
          computePackageContentHash(publicationPath).pipe(
            Effect.flatMap((currentHash) =>
              currentHash === stagedHash
                ? Effect.void
                : authoringRefused({
                    category: "conflict",
                    detail: "Prepared fork content changed before it could be applied",
                  }),
            ),
          ),
      }).pipe(Effect.asVoid),
    } as const;

    const step = yield* Effect.gen(function* () {
      switch (target.type) {
        case "skill":
          return forkStep(yield* SkillManager, {
            ...common,
            ...authoredTarget({ type: "skill", name }),
          });
        case "subagent":
          return forkStep(yield* SubagentManager, {
            ...common,
            ...authoredTarget({ type: "subagent", name }),
            buildArtifact: ({ change, materialization }) =>
              authoredNativeArtifact({
                type: "subagent",
                artifact,
                change,
                projected: enabled,
                materialization,
              }),
          });
        case "rule":
          return forkStep(yield* RuleManager, {
            ...common,
            ...authoredTarget({ type: "rule", name }),
          });
        case "hook":
          return forkStep(yield* HookManager, {
            ...common,
            ...authoredTarget({ type: "hook", name }),
          });
        case "knowledge":
          return forkStep(yield* KnowledgeManager, {
            ...common,
            ...authoredTarget({ type: "knowledge", name }),
          });
        case "pack":
          return forkStep(yield* PackManager, {
            ...common,
            ...authoredTarget({ type: "pack", owner: target.owner, name }),
          });
        case "mcp-server":
          return forkStep(yield* McpConnectionManager, {
            ...common,
            ...authoredTarget({ type: "mcp-server", name }),
            materializeInstall: (ref) =>
              materializeAuthoredMcpServer({
                ref,
                // The authored declaration is the last axm.json write before this install.
                entryJustPublished: true,
              }),
            buildArtifact: ({ change, materialization }) =>
              authoredNativeArtifact({
                type: "mcp-server",
                artifact,
                change,
                projected: enabled,
                materialization,
              }),
          });
      }
    });

    const plan: Plan<ForkExtensionRequirements> = {
      _tag: "Plan",
      name: forkExtensionPlanName,
      description: Option.some(
        `Create ${fqn} from ${selected.origin}; the source remains unchanged and the fork starts ${enabled ? "enabled" : "disabled"}`,
      ),
      presentation: operationPresentation(
        { imperative: "fork", past: "Forked", gerund: "Forking" },
        target.type,
      ),
      jobs: [{ concurrency: 1, steps: [step] }],
    };

    return {
      type: target.type,
      fqn,
      owner: target.owner,
      name,
      sourceFqn,
      origin: selected.origin,
      authoredPath,
      settingsPath,
      enabled,
      ...(changelogOmitted
        ? {
            notice: `CHANGELOG.md was not copied, so the fork's history starts at ${INITIAL_EXTENSION_VERSION}.`,
          }
        : {}),
      execution: yield* prepareExecutionCandidate(plan),
    } satisfies ForkExtensionCandidate;
  }, prepareWorkspaceRead("observations"));

// -----------------------------------------------------------------------------
// previewOrApply
// -----------------------------------------------------------------------------

/** Preview or apply a settled fork, resolving to one operation outcome. */
const previewOrApplyForkExtension = (candidate: ForkExtensionCandidate, execution: PlanExecution) =>
  resolveExecutionCandidate(candidate.execution, execution);

/**
 * Prepare an authored copy under a new identity. Supply `from` for a source that holds several extensions.
 * Ambiguous extensions, destination conflicts and content changes during staging fail the
 * operation.
 */
export const ForkExtension = {
  prepare: prepareForkExtension,
  previewOrApply: previewOrApplyForkExtension,
} as const;
