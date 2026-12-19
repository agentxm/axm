import {
  sameRegistryEndpoint,
  type RegistryEndpoint,
} from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import {
  buildReconciliationClosure,
  observeSatisfiedInstall,
  buildInstallOperation,
  buildPackMemberStep,
  targetFromRef,
  toLabel,
  StepFailureConversion,
  registrySourceArtifact,
  registrySourcePath,
  packProjections,
  installProjectionOptions,
  prepareInstructionProjection,
  prepareHookProjection,
  sourceResolutionFailureDetail,
  sourceResolutionRefused,
  type InstallStepRequirements,
  type ResolveInstallRequirements,
  type KernelFailure,
} from "@agentxm/workspace-kernel/reconciliation";
/**
 * Installing a pack.
 *
 * A pack install is a graph transition, not a package copy: the pack's own
 * package, every member its manifest resolves to, and every member the
 * previous graph owned and this one drops all change together. Workspace
 * source authority decides whether a locally-authored package may stand in
 * for a declared member, the minimum-release-age policy decides whether a
 * held-back release preserves the current graph or blocks, and the transition
 * is refused if the authority it was planned against changed underneath it.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import type * as Config from "effect/Config";
import {
  SettingsReader,
  WorkspaceLocation,
  acceptedLockedCanonicalPath,
  acceptedLockedResolutionRef,
  desiredNodeKey,
  desiredReachability,
  capturedManifestFor,
  acceptedCanonicalOwnership,
  desiredMcpSourceKey,
  McpSourceKey,
  type DesiredStateGraph,
  type ExtensionTarget,
} from "@agentxm/workspace-kernel/workspace-state";

import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";

import {
  HookManager,
  KnowledgeManager,
  McpConnectionManager,
  PackManager,
  RuleManager,
  SkillManager,
  SubagentManager,
} from "@agentxm/workspace-kernel/materialization";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { PackRef } from "@agentxm/extension-model/unstable/extensions/refs/pack";
import type { ExtensionName, Handle } from "@agentxm/extension-model/unstable/extensions";
import type { RegistrySource, Source } from "@agentxm/extension-model/unstable/sources/types";
import { type VersionRange } from "@agentxm/extension-model/unstable/version-constraints";
import {
  normalizeReleaseAgeRecords,
  PackDependencyMissing,
  PackDependencyUnsatisfied,
} from "@agentxm/workspace-kernel/resolution";
import {
  operationPresentation,
  type AcceptedContentObservation,
  type PlannedPackageSource,
  plannedPackageSource,
  type JobStepArtifactTarget,
  type Plan,
  type PlannedJobStep,
  installRefused,
  publicRecoveryValue,
  recoveryPositional,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  SourceHostProviders,
  resolveSource,
  sourceResolutionFailureCategory,
  type SourceResolutionFailure,
  formatRegistryProbe,
  parseRegistryInstallTarget,
  registryLoginSuggestions,
  type RegistryLookupProbe,
} from "@agentxm/workspace-kernel/sources";

import { configuredPackConstraintBlockPlan } from "../constraint-gate.js";
import {
  ACCEPTED_RESOLUTION_INCOMPATIBLE_BLOCKER_ID,
  acceptedResolutionIncompatibleRecovery,
  acceptedResolutionIncompatibleText,
  captureAgentOutputAuthority,
  nativePackageReferences,
} from "@agentxm/workspace-kernel/projection";
import { validatePackGraphPostcondition } from "../graph-transition.js";
import { exclusiveMemberWithdrawal } from "../member-withdrawal.js";
import { packMemberWithdrawals } from "./dropped-members.js";
import {
  requireUnchangedWorkspaceAuthority,
  selectPackGraphCapturing,
  type PackGraphSelection,
  type PackGraphSelectionRequest,
  type ScannedMemberManifest,
} from "../../install/graph-selection.js";
import {
  observeSourceRefContentKey,
  observeAcceptedContent,
} from "@agentxm/workspace-kernel/acquisition";

/** One pack graph transition and the policy that governs it. */
export interface PackInstallIntent extends PackGraphSelectionRequest {
  /** Update selected this graph before collecting native contributors. */
  readonly selectedUpdate?: PackGraphSelection;
  /** All aggregate sources selected by the enclosing install, for preflight only. */
  readonly projectionRefs?: ReadonlyArray<ExtensionRef>;
  /**
   * Reacquire the Pack's canonical content instead of reusing the installed
   * tree. Recovery sets this because the observed tree already diverged from
   * the accepted resolution, so reusing it would preserve the divergence.
   */
  readonly forceCanonical?: boolean;
}

/** A pack install request after grammar parsing, before anything is discovered. */
export interface ParsedPackInstallRequest {
  readonly owner: Option.Option<Handle>;
  readonly packName: Option.Option<ExtensionName>;
  readonly versionRange: Option.Option<VersionRange>;
  readonly resolvedInput: string;
  readonly inputKind:
    "name-input" | "name-input-with-version" | "registry-pattern-input" | "source-locator-input";
  readonly sourceResolution?: string;
}

/** One pack source lookup. */
export interface PackSourceRequest {
  readonly source: Source;
  readonly owner: Option.Option<Handle>;
  readonly packName: Option.Option<ExtensionName>;
  readonly versionRange: Option.Option<VersionRange>;
  readonly sourceResolution?: string;
}

/** A discovered pack ref and the registry hosts that were consulted for it. */
export interface PackDiscovery {
  readonly ref: PackRef;
  readonly probes: ReadonlyArray<RegistryLookupProbe>;
  readonly sourceLabel: string;
}

/** Discover every pack a locator exposes so the shared install selector can decide among them. */
export const discoverPackRefs: (
  request: PackSourceRequest,
) => Effect.Effect<
  ReadonlyArray<PackRef>,
  OperationRefused | Config.ConfigError,
  ResolveInstallRequirements
> = Effect.fnUntraced(function* (request: PackSourceRequest) {
  if (request.source.type === "registry") {
    return [(yield* discoverRegistryPack({ ...request, source: request.source })).ref];
  }
  const sources = yield* SourceHostProviders;
  const refs = yield* sources
    .find(request.source, {
      names: Option.toArray(request.packName),
      type: "pack",
      owner: request.owner,
      versionRange: request.versionRange,
    })
    .pipe(
      Effect.mapError((cause) =>
        cause._tag === "ConfigError" ? cause : sourceResolutionRefused(cause),
      ),
    );
  return refs.filter((ref): ref is PackRef => ref.type === "pack");
});

const isRemoteReadNotImplemented = (error: SourceResolutionFailure): boolean => {
  const detail = sourceResolutionFailureDetail(error);
  return detail.includes("not implemented") || detail.includes("not yet supported");
};

const summarizeLookupFailure = (error: SourceResolutionFailure): string =>
  `${sourceResolutionFailureDetail(error)} (${sourceResolutionFailureCategory(error)})`;

/**
 * Whether another local name in `graph` shares the MCP connection's source,
 * so withdrawing the connection keeps the package and its accepted
 * resolution for that name.
 */
const sharesMcpSource = (graph: DesiredStateGraph, name: string): boolean => {
  const node = graph.nodes.find((entry) => entry.type === "mcp-server" && entry.name === name);
  if (node === undefined || node.authority === "inline") return false;
  return Option.exists(desiredMcpSourceKey(node.identity), (key) =>
    graph.mcpSourceClosures.some(
      (closure) =>
        McpSourceKey.equals(closure.key, key) &&
        closure.localNames.some((localName) => localName !== name),
    ),
  );
};

const formatRegistrySourceLabel = (args: {
  readonly source: RegistrySource;
  readonly registryHosts: ReadonlyArray<{
    readonly name: string;
    readonly location: RegistryEndpoint;
  }>;
}): string => {
  const matched = args.registryHosts.find((host) =>
    sameRegistryEndpoint(host.location, args.source.location),
  );
  return matched === undefined
    ? args.source.location.href
    : `${matched.name} (${matched.location.href})`;
};

/** Whether a closure child's agents count toward the agents a Pack graph unit covers. */
const packInstallCoverage = (ref: ExtensionRef | undefined): "eligible" | "ineligible" => {
  switch (ref?.type) {
    case "skill":
    case "mcp-server":
    case "subagent":
    case "rule":
    case "hook":
      return "eligible";
    case "pack":
    case "knowledge":
    case undefined:
      return "ineligible";
  }
};

const failureDetail = (cause: unknown): string | undefined => {
  if (cause instanceof PackDependencyMissing) {
    return `Pack dependency ${cause.dependencyTarget} was not found`;
  }
  if (cause instanceof PackDependencyUnsatisfied) {
    return `Pack dependency ${cause.dependencyTarget} has no visible version satisfying ${cause.constraint}`;
  }
  if (typeof cause !== "object" || cause === null || !("detail" in cause)) return undefined;
  const detail = Reflect.get(cause, "detail");
  return typeof detail === "string" && detail.length > 0 ? detail : undefined;
};

/** The reference a Pack refused for a held member release carries. */
const HELD_PACK_RELEASE_BLOCKER_ID = "minimum-release-age";

/** Read the pack source grammar: which owner, which pack, which range. */
export const parsePackInstallRequest: (
  source: string,
) => Effect.Effect<ParsedPackInstallRequest, OperationRefused, ResolveInstallRequirements> =
  Effect.fnUntraced(function* (source: string) {
    const settings = yield* SettingsReader;
    const trimmed = source.trim();
    const parsed = parseRegistryInstallTarget(trimmed, {
      expectedType: "pack",
      allowBareName: true,
      allowBareVersionRange: true,
    });

    if (Result.isFailure(parsed)) {
      switch (parsed.failure.kind) {
        case "wrong-type":
          return yield* installRefused({
            category: "validation",
            detail: "Pack source must include /packs/ segment",
            suggestions: [
              {
                description:
                  "Use @owner/packs/pack-name format. The /packs/ segment distinguishes packs from skills.",
              },
            ],
          });
        case "missing-name":
          return yield* installRefused({
            category: "not_found",
            detail: "Pack source must include a pack name",
            suggestions: [{ description: "Use @owner/packs/pack-name format." }],
          });
        default:
          return {
            inputKind: "source-locator-input" as const,
            owner: Option.none<Handle>(),
            packName: Option.none<ExtensionName>(),
            versionRange: Option.none<VersionRange>(),
            resolvedInput: trimmed,
          };
      }
    }

    if (parsed.success.kind === "registry") {
      return {
        inputKind: "registry-pattern-input" as const,
        owner: Option.some(parsed.success.owner),
        packName: Option.some(parsed.success.name),
        versionRange: Option.fromUndefinedOr(parsed.success.versionRange),
        resolvedInput: trimmed,
      };
    }

    const owner = yield* settings.owner.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "internal",
          detail: "Configured workspace owner could not be read",
          cause,
        }),
      ),
      Effect.flatMap(
        Option.match({
          onNone: () =>
            Effect.fail(
              installRefused({
                category: "validation",
                detail: `Cannot resolve bare pack name "${parsed.success.name}" without a configured owner`,
                suggestions: [
                  {
                    description:
                      "Use the fully-qualified `@owner/packs/name` form, set `owner` in settings, or sign in.",
                    cmd: "axm login",
                  },
                ],
              }),
            ),
          onSome: Effect.succeed,
        }),
      ),
    );
    const versionRange = Option.fromUndefinedOr(parsed.success.versionRange);
    const resolvedInput = Option.match(versionRange, {
      onNone: () => `${owner}/packs/${parsed.success.name}`,
      onSome: (constraint) => `${owner}/packs/${parsed.success.name}@${constraint}`,
    });

    return {
      inputKind:
        parsed.success.versionRange === undefined
          ? ("name-input" as const)
          : ("name-input-with-version" as const),
      owner: Option.some(owner),
      packName: Option.some(parsed.success.name),
      versionRange,
      resolvedInput,
      sourceResolution: `${trimmed} -> ${resolvedInput}`,
    };
  });

/** Resolve the source the parsed pack request names. */
export const resolvePackSourceRequest: (
  request: ParsedPackInstallRequest,
) => Effect.Effect<PackSourceRequest, OperationRefused, ResolveInstallRequirements> =
  Effect.fnUntraced(function* (request: ParsedPackInstallRequest) {
    const source = yield* resolveSource(request.resolvedInput).pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "validation",
          detail: `Invalid source: ${cause.message}`,
          suggestions: [{ description: "Use @owner/packs/pack-name or just pack-name." }],
          cause,
        }),
      ),
    );
    return {
      source,
      owner: request.owner,
      packName: request.packName,
      versionRange: request.versionRange,
      ...(request.sourceResolution === undefined
        ? {}
        : { sourceResolution: request.sourceResolution }),
    };
  });

/**
 * Find the pack. When the first host cannot answer because remote reads are
 * unsupported, every configured `file://` registry is consulted in turn, and
 * every probe is recorded so the operator can see what was tried.
 */
const discoverRegistryPack = Effect.fnUntraced(function* (
  request: PackSourceRequest & { readonly source: RegistrySource },
) {
  const settings = yield* SettingsReader;
  const sources = yield* SourceHostProviders;
  if (Option.isNone(request.owner) || Option.isNone(request.packName)) {
    return yield* installRefused({
      category: "validation",
      detail: "Registry pack source must identify an owner and pack name",
    });
  }
  const owner = request.owner.value;
  const packName = request.packName.value;
  const findWith = (candidate: RegistrySource) =>
    sources.find(candidate, {
      names: [packName],
      type: "pack",
      owner: Option.some(owner),
      versionRange: request.versionRange,
    });
  const probes: Array<RegistryLookupProbe> = [];
  const probedEndpoints: Array<RegistryEndpoint> = [request.source.location];

  const initialResult = yield* findWith(request.source).pipe(Effect.result);
  if (initialResult._tag === "Failure" && initialResult.failure._tag === "ConfigError") {
    return yield* Effect.fail(initialResult.failure);
  }
  probes.push(
    initialResult._tag === "Success"
      ? {
          location: request.source.location.href,
          outcome: initialResult.success.length > 0 ? "matched" : "not-found",
          reason: Option.none(),
        }
      : {
          location: request.source.location.href,
          outcome: "error",
          reason: Option.some(summarizeLookupFailure(initialResult.failure)),
        },
  );

  let resolvedRefs: ReadonlyArray<PackRef> | undefined;
  let resolvedSource: RegistrySource = request.source;

  if (initialResult._tag === "Success" && initialResult.success.length > 0) {
    resolvedRefs = initialResult.success.filter((ref): ref is PackRef => ref.type === "pack");
  } else if (
    initialResult._tag === "Failure" &&
    isRemoteReadNotImplemented(initialResult.failure)
  ) {
    const registryHosts = yield* settings.registrySourceHosts.pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "internal",
          detail: "Configured registry hosts could not be read",
          cause,
        }),
      ),
    );
    const fallbackSources = registryHosts
      .filter((host) => host.location.transport === "file")
      .map(
        (host) =>
          ({
            type: "registry" as const,
            name: host.name,
            location: host.location,
            owner: Option.some(owner),
          }) satisfies RegistrySource,
      );

    for (const fallbackSource of fallbackSources) {
      if (sameRegistryEndpoint(fallbackSource.location, request.source.location)) continue;
      probedEndpoints.push(fallbackSource.location);
      const fallbackResult = yield* findWith(fallbackSource).pipe(Effect.result);
      probes.push(
        fallbackResult._tag === "Success"
          ? {
              location: fallbackSource.location.href,
              outcome: fallbackResult.success.length > 0 ? "matched" : "not-found",
              reason: Option.none(),
            }
          : {
              location: fallbackSource.location.href,
              outcome: "error",
              reason: Option.some(summarizeLookupFailure(fallbackResult.failure)),
            },
      );
      if (fallbackResult._tag === "Success" && fallbackResult.success.length > 0) {
        resolvedRefs = fallbackResult.success.filter((ref): ref is PackRef => ref.type === "pack");
        resolvedSource = fallbackSource;
        break;
      }
    }

    if (resolvedRefs === undefined) {
      return yield* installRefused({
        category: "network",
        detail: "Pack could not be fetched from registry",
        suggestions: [
          {
            description:
              "Remote registry discovery is not yet supported. Configure a file:// registry source or use a local registry source name.",
          },
        ],
      });
    }
  } else if (initialResult._tag === "Failure") {
    return yield* sourceResolutionRefused(initialResult.failure, [
      { description: "Verify the pack name and registry configuration." },
    ]);
  }

  const registryHosts = yield* settings.registrySourceHosts.pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "internal",
        detail: "Configured registry hosts could not be read",
        cause,
      }),
    ),
  );

  const ref = resolvedRefs?.[0];
  if (ref === undefined) {
    const loginSuggestions = yield* registryLoginSuggestions(probedEndpoints);
    return yield* installRefused({
      category: "not_found",
      detail: `Pack "${packName}" not found in registry`,
      suggestions: [
        { description: "Verify the pack name and check available packs." },
        ...loginSuggestions,
      ],
    });
  }

  return {
    ref,
    probes,
    sourceLabel: formatRegistrySourceLabel({ source: resolvedSource, registryHosts }),
  };
});

/** Render the probe evidence a discovery collected. */
export const packDiscoveryDiagnostics = (
  request: PackSourceRequest,
  discovery: PackDiscovery,
): ReadonlyArray<string> => [
  `Pack: ${discovery.ref.owner}/packs/${discovery.ref.pack.name}`,
  ...(request.sourceResolution === undefined
    ? []
    : [`Source resolution: ${request.sourceResolution}`]),
  ...(discovery.probes.length > 0
    ? [`Host resolution: ${discovery.probes.map(formatRegistryProbe).join("; ")}`]
    : []),
  `Source: ${discovery.sourceLabel}`,
  "Found pack",
];

/** Settle the pack this request installs, under the policy the operation declared. */
export const finalizePackInstallIntent = (
  request: ParsedPackInstallRequest,
  discovery: PackDiscovery,
  policy: Pick<PackInstallIntent, "releaseAgeEvaluation" | "heldRelease">,
): PackInstallIntent => ({
  packToInstall: discovery.ref,
  versionRange: request.versionRange,
  releaseAgeEvaluation: policy.releaseAgeEvaluation,
  heldRelease: policy.heldRelease,
});

/** Everything the pack graph transition reads and writes through. */
export type PackInstallRequirements =
  | InstallStepRequirements
  | ResolveInstallRequirements
  | SourceHostProviders
  | Path.Path
  | HookManager
  | KnowledgeManager
  | McpConnectionManager
  | PackManager
  | RuleManager
  | SkillManager
  | StepFailureConversion
  | SubagentManager;

/**
 * The authority scan's decodes of the manifests of `type` for the members one
 * manager preparation receives, in a map owned by that one call. A manager
 * takes a decode only for the same package root and type.
 */
const scannedManifests = (
  path: Path.Path,
  memberManifests: ReadonlyArray<ScannedMemberManifest>,
  type: ScannedMemberManifest["type"],
  names: ReadonlyArray<string>,
) => {
  const entries = memberManifests.flatMap((entry) =>
    entry.type === type && names.includes(entry.name)
      ? Option.toArray(
          Option.map(
            capturedManifestFor(path, Option.some(entry.manifest), entry.packageRoot, type),
            (
              manifest,
            ): [string, { readonly packageRoot: string; readonly manifest: typeof manifest }] => [
              entry.name,
              { packageRoot: entry.packageRoot, manifest },
            ],
          ),
        )
      : [],
  );
  return entries.length === 0 ? {} : { preparedManifests: new Map(entries) };
};

/** Select a Pack once, before the enclosing install prepares shared native units. */
export const preparePackInstallGraph = (intent: PackInstallIntent) =>
  selectPackGraphCapturing(intent).pipe(
    Effect.mapError((cause) => {
      if (cause._tag === "OperationRefused") return cause;
      const memberFailure = failureDetail(cause);
      const identity = `${intent.packToInstall.owner}/packs/${intent.packToInstall.name}`;
      return installRefused({
        category: "conflict",
        detail: `Pack ${identity} could not be expanded${memberFailure === undefined ? "" : `: ${memberFailure}`}`,
        cause,
      });
    }),
  );

/** The single atomic closure a settled pack intent becomes. */
export const planPackInstall: (
  intent: PackInstallIntent,
) => Effect.Effect<Plan<InstallStepRequirements>, OperationRefused, PackInstallRequirements> =
  Effect.fnUntraced(function* (intent: PackInstallIntent) {
    const conversion = yield* StepFailureConversion;
    const projectionRefusal = (cause: KernelFailure) => {
      const failure = conversion.toStepFailure(cause);
      return installRefused({
        category: failure.category,
        title: failure.title,
        detail: failure.detail,
        metadata: failure.metadata,
        retryable: failure.retryable,
        suggestions: failure.suggestions,
        cause,
      });
    };
    const location = yield* WorkspaceLocation;
    const path = yield* Path.Path;
    const packManager = yield* PackManager;
    const ruleManager = yield* RuleManager;
    const hookManager = yield* HookManager;
    const knowledgeManager = yield* KnowledgeManager;

    const packIdentity = `${intent.packToInstall.owner}/packs/${intent.packToInstall.name}`;
    // A selection this call makes hands over the manifests its authority scan
    // read for workspace-authored members; one prepared elsewhere hands none.
    const { selection, memberManifests } =
      intent.selectedUpdate === undefined
        ? yield* preparePackInstallGraph(intent)
        : {
            selection: intent.selectedUpdate,
            memberManifests: [] satisfies ReadonlyArray<ScannedMemberManifest>,
          };
    if (selection.kind === "authority-blocked") {
      const suggestions = selection.blockers
        .flatMap((fact) => fact.recovery)
        .filter(
          (suggestion, index, all) =>
            all.findIndex((candidate) => candidate.description === suggestion.description) ===
            index,
        );
      return {
        _tag: "Plan",
        name: "Install pack",
        description: Option.some("Workspace source authority prevents this pack graph transition."),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "error",
                subjects: [{ type: "pack", name: intent.packToInstall.pack.name }],
                label: packIdentity,
                errorMessage: selection.blockers.map((fact) => fact.detail).join("; "),
                blockingConditionIds: selection.blockers.map((fact) => fact.id),
                artifact: {
                  path: "pack graph",
                  scope: location.scope,
                  change: "unchanged",
                  fileCount: 0,
                },
              },
            ],
          },
        ],
        presentation: operationPresentation(
          { imperative: "install", past: "Installed", gerund: "Installing" },
          "pack",
        ),
        riskConditions: selection.blockers.map((fact) => ({
          level: "blocked" as const,
          id: fact.id,
          detail: fact.detail,
          errorCode: "conflict" as const,
        })),
        failureSuggestions: suggestions,
      } satisfies Plan<InstallStepRequirements>;
    }
    if (selection.kind === "constraint-blocked") {
      return configuredPackConstraintBlockPlan({
        operation: "install",
        problems: selection.conflicts,
        blockedPacks: [{ identity: packIdentity, name: intent.packToInstall.pack.name }],
      });
    }
    if (selection.kind === "accepted-incompatible") {
      const detail = acceptedResolutionIncompatibleText(selection.mismatch.fact);
      return {
        _tag: "Plan",
        name: "Install pack",
        description: Option.some(
          "A member's accepted resolution no longer satisfies its effective constraint",
        ),
        presentation: operationPresentation(
          { imperative: "install", past: "Installed", gerund: "Installing" },
          "pack",
        ),
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "error",
                subjects: [{ type: "pack", name: intent.packToInstall.pack.name }],
                label: packIdentity,
                errorMessage: detail,
                blockingConditionIds: [ACCEPTED_RESOLUTION_INCOMPATIBLE_BLOCKER_ID],
                artifact: {
                  path: "pack graph",
                  scope: location.scope,
                  change: "unchanged",
                  fileCount: 0,
                },
              },
            ],
          },
        ],
        riskConditions: [
          {
            level: "blocked" as const,
            id: ACCEPTED_RESOLUTION_INCOMPATIBLE_BLOCKER_ID,
            detail,
            errorCode: "conflict" as const,
          },
        ],
        failureSuggestions: [acceptedResolutionIncompatibleRecovery(selection.mismatch.fqn)],
      } satisfies Plan<InstallStepRequirements>;
    }
    const releaseAge = {
      evaluatedAt: DateTime.formatIso(intent.releaseAgeEvaluation.evaluatedAt),
      holdbacks: normalizeReleaseAgeRecords(selection.holdbacks),
      bypasses: normalizeReleaseAgeRecords(selection.bypasses),
    };

    if (selection.kind === "held") {
      const presentation = operationPresentation(
        { imperative: "install", past: "Installed", gerund: "Installing" },
        "pack",
      );
      if (selection.preserved) {
        return {
          _tag: "Plan",
          name: "Install pack",
          description: Option.some(
            "The current pack graph is unchanged while a required release ages",
          ),
          presentation,
          jobs: [],
          releaseAge,
        } satisfies Plan<InstallStepRequirements>;
      }
      // The refusal is a step as well as a risk, so a sweep that composes this
      // Pack's steps into one plan still refuses it.
      return {
        _tag: "Plan",
        name: "Install pack",
        description: Option.some(
          "The selected pack graph includes a release held by the minimum release age",
        ),
        presentation,
        jobs: [
          {
            concurrency: 1,
            steps: [
              {
                readiness: "error",
                subjects: [{ type: "pack", name: intent.packToInstall.pack.name }],
                label: packIdentity,
                errorMessage: `Pack ${packIdentity} requires a release the minimum release age still holds back, and no complete usable accepted resolution can be preserved`,
                blockingConditionIds: [HELD_PACK_RELEASE_BLOCKER_ID],
                artifact: {
                  path: "pack graph",
                  scope: location.scope,
                  change: "unchanged",
                  fileCount: 0,
                },
              },
            ],
          },
        ],
        releaseAge,
        riskConditions: [
          {
            level: "blocked" as const,
            id: HELD_PACK_RELEASE_BLOCKER_ID,
            detail: "The selected pack graph has no complete usable accepted resolution.",
            errorCode: "conflict" as const,
          },
        ],
      } satisfies Plan<InstallStepRequirements>;
    }

    const { authority, proposedGraph, refs } = selection;
    const graph = authority.graph;
    // The transition's under-lock check needs only the scan's fingerprint, so
    // no closure the plan returns holds the scan or its member manifests.
    const authorityFingerprint = authority.fingerprint;
    const priorNativeAuthority = yield* captureAgentOutputAuthority().pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "conflict",
          detail: "Cannot establish prior Pack native ownership",
          cause,
        }),
      ),
    );
    const proposedRefs = intent.projectionRefs ?? refs;
    // The proposed graph resolves activation preferences once for all consumers.
    // A fresh member the graph does not yet hold has no postcondition on activation.
    const activation = new Map(
      proposedGraph.nodes.map(({ type, name, enabled }) => [desiredNodeKey(type, name), enabled]),
    );
    const expectedMemberActivation = ({ type, name }: ExtensionTarget) =>
      activation.get(desiredNodeKey(type, name));
    // Eligibility belongs to the adding Pack. Preflight includes enabled
    // contributors from the complete proposal, including neighboring Packs.
    const projection = <T extends "hook" | "rule" | "knowledge">(type: T) => {
      const additions = refs.filter((ref) => ref.type === type);
      const options = installProjectionOptions(graph, priorNativeAuthority, additions);
      const contributors = proposedRefs.filter(
        (ref): ref is Extract<ExtensionRef, { type: T }> =>
          ref.type === type && expectedMemberActivation(targetFromRef(ref)) !== false,
      );
      return {
        options,
        contributors,
        preflight: {
          ...options,
          ...scannedManifests(path, memberManifests, type, contributors.map(extensionRefName)),
        },
      };
    };
    const hook = projection("hook");
    const rule = projection("rule");
    const knowledge = projection("knowledge");
    const inspectMembers = Effect.fnUntraced(function* (
      members: ReadonlyArray<ExtensionRef>,
      hooks: ReadonlyArray<AcceptedContentObservation> = [],
    ) {
      const packageSources: PlannedPackageSource[] = [];
      const acceptedContent: AcceptedContentObservation[] = [];
      const retained: AcceptedContentObservation[] = [];
      for (const ref of members) {
        if (intent.forceCanonical === true || ref.type === "pack" || ref.refType === "workspace") {
          packageSources.push(plannedPackageSource(ref));
          continue;
        }
        const target = { type: ref.type, name: extensionRefName(ref) };
        const observed =
          hooks.find(({ type, name }) => type === target.type && name === target.name) ??
          (yield* observeAcceptedContent(target).pipe(
            Effect.mapError((cause) =>
              installRefused({
                category: "internal",
                detail: `Accepted canonical content for ${target.name} could not be inspected`,
                cause,
              }),
            ),
          )).observed;
        if (
          observed.usable &&
          observed.usable.contentKey === (yield* observeSourceRefContentKey(ref))
        ) {
          packageSources.push(plannedPackageSource(ref, { acquire: false }));
          retained.push(observed);
        } else {
          packageSources.push(plannedPackageSource(ref));
          acceptedContent.push(observed);
        }
      }
      return { packageSources, acceptedContent: Object.freeze(acceptedContent), retained };
    });
    const prepareProjections = Effect.fnUntraced(function* (
      types: ReadonlySet<ExtensionRef["type"]>,
      desiredGraph: DesiredStateGraph,
      members: ReadonlyArray<ExtensionRef> = [],
    ) {
      const preparedHook = types.has("hook")
        ? yield* prepareHookProjection(
            hookManager,
            hook.contributors,
            { ...hook.preflight, desiredGraph },
            desiredGraph,
            proposedRefs,
          ).pipe(Effect.mapError(projectionRefusal))
        : undefined;
      const hookExposures =
        preparedHook === undefined
          ? []
          : yield* Effect.fromResult(preparedHook.exposure).pipe(
              Effect.mapError(projectionRefusal),
            );
      // Keep inspection failures behind the existing projection and member refusals.
      const inspection = yield* Effect.result(
        inspectMembers(members, preparedHook?.acceptedContent),
      );
      const acceptedContent = Result.isSuccess(inspection) ? inspection.success.retained : [];
      const ruleExposures = types.has("rule")
        ? yield* prepareInstructionProjection(
            ruleManager,
            rule.contributors,
            { ...rule.preflight, desiredGraph, acceptedContent },
            desiredGraph,
            proposedRefs,
          ).pipe(
            Effect.flatMap(({ exposure }) => Effect.fromResult(exposure)),
            Effect.mapError(projectionRefusal),
          )
        : [];
      const knowledgeExposures = types.has("knowledge")
        ? yield* prepareInstructionProjection(
            knowledgeManager,
            knowledge.contributors,
            { ...knowledge.preflight, desiredGraph, acceptedContent },
            desiredGraph,
            proposedRefs,
          ).pipe(
            Effect.flatMap(({ exposure }) => Effect.fromResult(exposure)),
            Effect.mapError(projectionRefusal),
          )
        : [];
      return {
        inspection,
        exposures: [...hookExposures, ...ruleExposures, ...knowledgeExposures],
      };
    });
    const selectedTypes = new Set(refs.map((ref) => ref.type));
    const { inspection, exposures } = yield* prepareProjections(selectedTypes, proposedGraph, refs);
    const currentPackNode = graph.nodes.find(
      (node) => node.type === "pack" && node.name === intent.packToInstall.pack.name,
    );
    const preservedPackActivation = currentPackNode?.enabled ?? true;
    // A fresh member absent from the proposed graph inherits the Pack's activation.
    const memberEnabled = (ref: ExtensionRef) =>
      expectedMemberActivation(targetFromRef(ref)) ?? preservedPackActivation;

    const acceptedPackRef = yield* acceptedLockedResolutionRef({
      type: "pack",
      name: intent.packToInstall.name,
    }).pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "internal",
          detail: `The accepted source for Pack ${packIdentity} could not be reconstructed`,
          cause,
        }),
      ),
    );
    const retained = Result.isSuccess(inspection) ? inspection.success.retained : [];
    const declaration = { name: intent.packToInstall.pack.name, versionRange: intent.versionRange };
    const satisfiedPack =
      intent.forceCanonical !== true &&
      currentPackNode !== undefined &&
      Option.isSome(
        yield* observeSatisfiedInstall({ ref: intent.packToInstall, declaration }, "plan").pipe(
          Effect.mapError((cause) =>
            installRefused({ category: cause.category, detail: cause.detail, cause }),
          ),
        ),
      );
    // A reused package does not advance just because a sibling does. The
    // child and the enclosing graph describe the same source decision.
    const sources = refs.map((ref) => {
      const target = targetFromRef(ref);
      const keep =
        ref.refType === "workspace" ||
        (ref.type === "pack"
          ? satisfiedPack
          : retained.some((member) => member.type === target.type && member.name === target.name));
      const change: JobStepArtifactTarget["change"] = keep
        ? "unchanged"
        : graph.nodes.some((node) => node.type === target.type && node.name === target.name)
          ? "updated"
          : "created";
      return { ref, change };
    });

    const { packageSources, acceptedContent } = yield* Effect.fromResult(inspection);

    const { previousMembers, dropped: unresolvedDroppedTargets } = yield* packMemberWithdrawals({
      pack: intent.packToInstall,
      graph,
      refs,
    });
    // A row that advances names the version it leaves: the accepted one, read
    // from the same lock entries that decide which members the Pack drops.
    const acceptedVersion = (ref: ExtensionRef) =>
      ref.refType === "registry" || ref.refType === "workspace" ? ref.version : undefined;
    const previousPackVersion = Option.match(acceptedPackRef, {
      onNone: () => undefined,
      onSome: acceptedVersion,
    });
    const previousVersions = new Map(
      previousMembers.flatMap(({ ref }) => {
        const version = acceptedVersion(ref);
        return version === undefined ? [] : [[`${ref.type}:${ref.name}`, version] as const];
      }),
    );
    const installSteps = yield* Effect.forEach(
      sources,
      ({
        ref,
        change,
      }): Effect.Effect<
        PlannedJobStep<InstallStepRequirements>,
        never,
        | HookManager
        | KnowledgeManager
        | McpConnectionManager
        | RuleManager
        | SkillManager
        | SubagentManager
        | WorkspaceLocation
        | InstallStepRequirements
      > =>
        ref.type === "pack"
          ? Effect.succeed(
              buildInstallOperation(packManager, {
                toStepFailure: conversion.toStepFailure,
                plannedArtifact: registrySourceArtifact({
                  ref,
                  scope: location.scope,
                  change,
                  previousVersion: previousPackVersion,
                }),
                ref,
                nativeInsertionEligible:
                  desiredReachability(graph, targetFromRef(ref)).decision === "not-reached",
                declaration,
                // Path and Git packages may change companions without a
                // manifest change. Materialize the selected update snapshot.
                force:
                  intent.forceCanonical === true ||
                  (intent.selectedUpdate !== undefined &&
                    (ref.refType === "local" || ref.refType === "git-hosted")),
                buildArtifact: ({ change }) =>
                  Effect.succeed(
                    registrySourceArtifact({
                      ref,
                      scope: location.scope,
                      change,
                      previousVersion: previousPackVersion,
                    }),
                  ),
              }),
            )
          : buildPackMemberStep({
              ref,
              change,
              previousVersion: previousVersions.get(`${ref.type}:${extensionRefName(ref)}`),
              force: intent.forceCanonical === true,
              authorizeDistributionSelection: true,
              nativeInsertionEligible:
                desiredReachability(graph, targetFromRef(ref)).decision === "not-reached",
              strictAgentSync: true,
              desiredEnabled: memberEnabled(ref),
              toStepFailure: conversion.toStepFailure,
            }),
      { concurrency: 1 },
    );
    const droppedTargets = yield* Effect.forEach(
      unresolvedDroppedTargets,
      (dropped) =>
        acceptedLockedCanonicalPath({
          type: dropped.target.type,
          name: dropped.target.name,
        }).pipe(
          Effect.map((canonicalPath) => ({
            ...dropped,
            sourcePath: Option.match(canonicalPath, {
              onNone: () => toLabel(dropped.target),
              onSome: (value) => path.relative(location.baseDir, value),
            }),
          })),
          Effect.mapError((cause) =>
            installRefused({
              category: "internal",
              detail: `Accepted canonical path for ${dropped.target.name} could not be read`,
              cause,
            }),
          ),
        ),
      { concurrency: 1 },
    );

    // A dropped MCP connection or Hook keeps its native registrations, as it
    // does when its Pack is uninstalled, so a package its withdrawal would
    // delete can only go once no retained registration runs its code. Judge
    // removability as the withdrawal does: a package another accepted binding
    // or another local name of the same MCP source still uses stays. Refuse
    // before any write and name the explicit withdrawal that lets the
    // transition proceed.
    for (const { target } of droppedTargets) {
      if (target.type !== "hook" && target.type !== "mcp-server") continue;
      if (target.type === "mcp-server" && sharesMcpSource(graph, target.name)) continue;
      const packageRoot = Option.getOrUndefined(
        yield* acceptedCanonicalOwnership({ type: target.type, name: target.name }).pipe(
          Effect.mapError((cause) =>
            installRefused({
              category: "internal",
              detail: `Accepted package ownership could not be read for ${toLabel(target)}`,
              cause,
            }),
          ),
        ),
      )?.removablePath;
      if (packageRoot === undefined) continue;
      const retained = yield* nativePackageReferences({
        workspaceRoot: location.baseDir,
        nativeDirectoryInputs: location.nativeDirectoryInputs,
        scope: location.scope,
        packageRoot,
      }).pipe(
        Effect.mapError((cause) =>
          installRefused({
            category: "conflict",
            detail: `Native registrations referencing ${toLabel(target)} could not be inspected`,
            cause,
          }),
        ),
      );
      if (retained.length > 0)
        return yield* installRefused({
          category: "conflict",
          detail: `Pack ${packIdentity} no longer requires ${toLabel(target)}, but retained native registrations run its package code at ${retained.join(", ")}`,
          recover: `Disable ${toLabel(target)} to withdraw those registrations, then retry.`,
          invocation: {
            command: [target.type === "hook" ? "hooks" : "mcps", "disable"],
            arguments: [recoveryPositional(publicRecoveryValue(target.name))],
          },
        });
    }

    const uninstallSteps = yield* Effect.forEach(
      droppedTargets,
      ({ target, sourcePath, previousVersion }) =>
        exclusiveMemberWithdrawal(target, conversion.toStepFailure, {
          path: sourcePath,
          scope: location.scope,
          ...(previousVersion === undefined ? {} : { previousVersion }),
        }),
      { concurrency: 1 },
    );

    const resolvedTargets = refs.map(targetFromRef);
    const artifactTargets: ReadonlyArray<JobStepArtifactTarget> = [
      ...sources.map(({ ref, change }) => ({
        path: registrySourcePath(ref, location.scope),
        change,
      })),
      ...droppedTargets.map((dropped): JobStepArtifactTarget => ({
        path: dropped.sourcePath,
        change: "removed",
      })),
    ];
    // Keep selection and withdrawal refusals in their existing order. A
    // last withdrawal still rewrites the region for surviving contributors.
    const withdrawnTypes = new Set(
      droppedTargets.flatMap(({ target }) => (selectedTypes.has(target.type) ? [] : [target.type])),
    );
    const withdrawnExposures =
      withdrawnTypes.size === 0
        ? []
        : (yield* prepareProjections(withdrawnTypes, {
            ...proposedGraph,
            // The manifest proposal still sees the old settings. Each exclusive
            // withdrawal removes its own preference before the final render.
            problems: proposedGraph.problems.filter(
              (problem) =>
                problem.type !== "member-configuration-unbound" ||
                !droppedTargets.some(
                  ({ target }) =>
                    target.type === problem.extensionType && target.name === problem.name,
                ),
            ),
          })).exposures;
    const projections = yield* packProjections({
      nativeProjections: { hook: hook.options, rule: rule.options, knowledge: knowledge.options },
      types: new Set([...selectedTypes, ...withdrawnTypes]),
    });
    // The pack's own row reads this closure's artifact, so it carries the same
    // version facts a member's artifact does: a pack that commits showed `-`
    // where every leaf showed what it moved to.
    const packRef = refs.find((ref) => ref.type === "pack");
    const packVersion =
      packRef?.refType === "registry" || packRef?.refType === "workspace"
        ? packRef.version
        : undefined;
    const graphStep = yield* buildReconciliationClosure({
      toStepFailure: conversion.toStepFailure,
      label: packIdentity,
      ...(desiredReachability(graph, { type: "pack", name: intent.packToInstall.name }).decision ===
      "not-reached"
        ? { documentRoundTrip: { identity: packIdentity, mode: "introduce" as const } }
        : {}),
      message: `Installed ${packIdentity} and ${refs.length - 1} pack member${refs.length === 2 ? "" : "s"}`,
      artifact: {
        path: "pack graph",
        scope: location.scope,
        change: currentPackNode === undefined ? "created" : "updated",
        targets: artifactTargets,
        ...(packVersion === undefined ? {} : { version: packVersion }),
        ...(previousPackVersion === undefined || previousPackVersion === packVersion
          ? {}
          : { previousVersion: previousPackVersion }),
      },
      // Withdraw dropped members while the accepted Pack row still routes
      // them, so each manager can locate the package, native outputs and
      // resolution it owns; then advance the Pack and its members, and render
      // aggregate units once from the final graph. Pack uninstall follows the
      // same order.
      projections,
      children: [
        ...uninstallSteps.map((step) => ({ step, coverage: "ineligible" as const })),
        ...installSteps.map((step, index) => ({
          step,
          coverage: packInstallCoverage(refs[index]),
        })),
      ],
      // The plan was built against one workspace authority; if that authority
      // moved, this candidate describes a decision that is no longer available.
      preTransition: requireUnchangedWorkspaceAuthority(intent.packToInstall, authorityFingerprint),
      validate: validatePackGraphPostcondition({
        requiredPacks: [
          {
            name: intent.packToInstall.name,
            identity: packIdentity,
            enabled: preservedPackActivation,
          },
        ],
        requiredMembers: resolvedTargets.flatMap((target) => {
          if (target.type === "pack") return [];
          const enabled = expectedMemberActivation(target);
          return enabled === undefined
            ? [{ type: target.type, name: target.name, packIdentity }]
            : [{ type: target.type, name: target.name, packIdentity, enabled }];
        }),
        absent: droppedTargets.map(({ target }) => target),
      }),
    });

    return {
      _tag: "Plan",
      name: "Install pack",
      description: Option.none(),
      presentation: operationPresentation(
        { imperative: "install", past: "Installed", gerund: "Installing" },
        "pack",
      ),
      jobs: [
        {
          concurrency: 1,
          steps: [
            {
              ...graphStep,
              subjects: [{ type: "pack", name: intent.packToInstall.pack.name }],
              packageSources,
              contributesInstructions: refs.some(
                (ref) => (ref.type === "rule" || ref.type === "knowledge") && memberEnabled(ref),
              ),
              ...(acceptedContent.length === 0 ? {} : { acceptedContent }),
              exposureRefs: [
                ...refs.filter(
                  (ref) =>
                    ref.refType !== "workspace" &&
                    ref.type !== "pack" &&
                    expectedMemberActivation(targetFromRef(ref)) !== false,
                ),
                ...exposures,
                ...withdrawnExposures,
              ],
              previousPackMembers: previousMembers,
            },
          ],
        },
      ],
      releaseAge,
    } satisfies Plan<InstallStepRequirements>;
  });
