import {
  workspaceSubjectNoun,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import { instructionReadiness } from "../instruction-readiness.js";
import type { PlanSources } from "@agentxm/workspace-kernel/planning";
import { combineNativeLocationOutcomes } from "@agentxm/workspace-kernel/locations";
/**
 * Activation: turning one installed extension on or off without changing
 * what the workspace acquired.
 *
 * All seven extension types share settlement and realization, with separate
 * enable and disable requests so only enabling needs release-age policy: the
 * desired-state graph records the preference and decides what is active, and
 * the reconciliation recipe realizes what the graph says — materializing what
 * became active through the same steps `axm sync` runs, withdrawing what
 * became inactive through the manager that owns its projection, and rendering
 * shared aggregate units once for the whole change.
 *
 * Disabling a leaf preserves its canonical content and accepted resolution.
 * Disabling a Pack withdraws its dependency route and retires exclusive
 * acquired members. A type whose projection shares a file with instruction
 * management reconciles that file inside the same transaction, so the
 * workspace is never left with a settings change the files do not reflect.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import {
  McpConfigInvalid,
  McpSharedTargetConflict,
  resolveMcpInvocation,
  readPluginMcpDefinition,
} from "@agentxm/workspace-kernel/agent-adapters";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import type { RegistryClientFactory } from "@agentxm/registry-client";

import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  resolveInstalledIdentifierNameOrInput,
  SourceHostProviders,
  WorkspaceCatalog,
  type SourceResolutionFailure,
} from "@agentxm/workspace-kernel/sources";
import {
  HookManager,
  SkillManager,
  RuleManager,
  KnowledgeManager,
  PackManager,
  McpConnectionManager,
  SubagentManager,
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type McpConnectionInstallRequirements,
} from "@agentxm/workspace-kernel/materialization";
import { relevantPackConstraintProblems } from "@agentxm/extension-kinds/packs";
import {
  prepareEnabledRealization,
  prepareDisabledRealization,
  type DesiredStateProposal,
  type SyncSelection,
  proposeDesiredState,
  realizeActivation,
  type ActivationRealization,
  type RealizationVerification,
  StepFailureConversion,
  withAdaptedStepFailures,
  type KernelFailure,
  type StepFailureConversionService,
  type SyncPolicyFailure,
  type RecipeRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  ReleaseAgePosture,
  type ExtensionResolutionFailed,
  type PackDependencyResolutionFailure,
  type SourceAuthorityBlocked,
} from "@agentxm/workspace-kernel/resolution";
import {
  CodingAgentRepository,
  instructionReadinessDetail,
  type ProjectionParticipantRequirements,
} from "@agentxm/workspace-kernel/projection";
import {
  OperationJournal,
  ResolvePlanInteraction,
  type AgentOutputOperation,
  type JobStepArtifact,
  type JobStepArtifactReference,
  type JobStepArtifactTarget,
  type JobStepResult,
  type OperationResult,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
  type AgentOutputStatus,
  OperationRefused,
  installRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  describeMcpConnection,
  executionWithdrawalJudgedRoot,
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
  type PlanResolutionFailure,
} from "@agentxm/workspace-kernel/planning";
import {
  type WorkspaceOperations,
  runWorkspaceTransaction,
  problemsAffectingSubject,
  unresolvedPackRoutes,
  unresolvedPackRoutesText,
  acceptedCanonicalObservationOfKeptRoot,
  desiredPackageKey,
  desiredStateProblemsText,
  acceptedPackageConflict,
  capturedManifestFor,
  observeDesiredCanonicalCapturing,
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  SettingsWriter,
  AgentOutputStatusProvider,
  WorkspaceLocation,
  WorkspaceRecords,
  type DesiredExtensionNode,
  type DesiredStateGraph,
  type AcceptedCanonicalObservation,
  type AcceptedCanonicalRefError,
  settingsDisplayPath,
  prepareWorkspaceRead,
  workspaceContentQuery,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  FootprintRecorder,
  type WorkspaceTransactionScope,
} from "@agentxm/workspace-kernel/settlement";

// -----------------------------------------------------------------------------
// Request and settled candidate
// -----------------------------------------------------------------------------

/** Turn one installed extension on or off. */
interface ActivationTarget {
  readonly type: ExtensionType;
  readonly name: string;
}

export type EnableExtensionRequest = ActivationTarget;
export type DisableExtensionRequest = ActivationTarget;

interface SetActivationRequest {
  readonly type: ExtensionType;
  /** As the operator named it: a bare name or a fully-qualified identifier. */
  readonly name: string;
  readonly enabled: boolean;
}

/** A request the workspace already satisfies. */
export interface ActivationUnchanged {
  readonly _tag: "Unchanged";
  readonly type: ExtensionType;
  readonly name: string;
  readonly enabled: boolean;
  readonly message: string;
}

/** A settled activation change: everything the plan needs, decided. */
interface SettledActivation {
  readonly _tag: "SetActivation";
  readonly connectionReview?: string;
  readonly type: ExtensionType;
  /** The installed name, after resolving a fully-qualified identifier. */
  readonly name: string;
  readonly enabled: boolean;
  readonly scope: WorkspaceScope;
  readonly artifact: JobStepArtifact;
  /** What the graph will say, and how the change is realized. */
  readonly realization: ActivationRealization;
  /** The refusal that stops the change before it is offered, when there is one. */
  readonly blocked: Option.Option<OperationRefused>;
  /** The refusal the change meets when it runs: what it needs is not there to project. */
  readonly refusal: Option.Option<OperationRefused>;
  /** A holdback or lifecycle warning the operator sees before approving. */
  readonly warning: Option.Option<string>;
  /** Per-agent output statuses this change projects, where the type reports them. */
  readonly agentOutputStatuses: ReadonlyArray<AgentOutputStatus>;
}

/** Every failure settling an activation request can surface. */
export type ActivationFailure =
  | AcceptedCanonicalRefError
  | OperationRefused
  | ExtensionManagerFailure
  | ExtensionResolutionFailed
  | PackDependencyResolutionFailure
  | SourceAuthorityBlocked
  | SourceResolutionFailure;

/** Everything settling and resolving an activation needs. */
export type ActivationRequirements =
  | CodingAgentRepository
  | AgentOutputStatusProvider
  | HookManager
  | SkillManager
  | RuleManager
  | KnowledgeManager
  | PackManager
  | McpConnectionManager
  | FileSystem.FileSystem
  | FootprintRecorder
  | RegistryClientFactory
  | ManagerRequirements
  | OperationJournal
  | Path.Path
  | McpConnectionInstallRequirements
  | ProjectionParticipantRequirements
  | RecipeRequirements
  | DesiredStateReader
  | LockfileReader
  | SettingsReader
  | SettingsWriter
  | ResolvePlanInteraction
  | Scope.Scope
  | SourceHostProviders
  | StepFailureConversion
  | SubagentManager
  | WorkspaceCatalog
  | WorkspaceLocation
  | WorkspaceRecords
  | WorkspaceOperations
  | WorkspaceTransactionScope;

// -----------------------------------------------------------------------------
// Shared vocabulary
// -----------------------------------------------------------------------------

/** How the plan names its subject, matching the command that raised it. */
const PLAN_SUBJECT = {
  skill: "skill",
  subagent: "subagent",
  "mcp-server": "MCP connection",
  rule: "rules",
  hook: "hooks",
  knowledge: "knowledge bundle",
  pack: "pack",
} as const satisfies Record<ExtensionType, string>;

/** The subject as a message names it, in the quoting each command has always used. */
const quotedSubject = (type: ExtensionType, name: string): string => {
  switch (type) {
    case "skill":
      return `Skill '${name}'`;
    case "subagent":
      return `Subagent '${name}'`;
    case "mcp-server":
      return `MCP connection "${name}"`;
    case "rule":
      return `rule "${name}"`;
    case "hook":
      return `hook extension "${name}"`;
    case "knowledge":
      return `Knowledge bundle "${name}"`;
    case "pack":
      return `Pack "${name}"`;
  }
};

const unchanged = (
  request: SetActivationRequest,
  name: string,
  message: string,
): ActivationUnchanged => ({
  _tag: "Unchanged",
  type: request.type,
  name,
  enabled: request.enabled,
  message,
});

const alreadySettled = (request: SetActivationRequest, name: string): ActivationUnchanged =>
  unchanged(
    request,
    name,
    `${quotedSubject(request.type, name)} is already ${request.enabled ? "enabled" : "disabled"}`,
  );

/**
 * A request naming a subject the workspace does not hold, settled the way the
 * type's command has always answered it: a refusal, or a statement that there
 * is nothing to change. The command that inspects what the workspace does
 * hold is the application's to name; the refusal states only the fact.
 */
const notHeld = (
  request: SetActivationRequest,
  name: string,
): Effect.Effect<ActivationUnchanged, OperationRefused> => {
  switch (request.type) {
    case "skill":
    case "subagent":
      return installRefused({
        category: "not_found",
        detail: `${quotedSubject(request.type, name)} is not installed`,
      });
    case "knowledge":
    case "pack":
      return installRefused({
        category: "not_found",
        detail: `${quotedSubject(request.type, name)} is not configured`,
      });
    case "mcp-server":
    case "rule":
    case "hook":
      return Effect.succeed(
        unchanged(request, name, `${quotedSubject(request.type, name)} is not configured`),
      );
  }
};

const findNode = (
  graph: DesiredStateGraph,
  type: ExtensionType,
  name: string,
): DesiredExtensionNode | undefined =>
  graph.nodes.find((node) => node.type === type && node.name === name);

/**
 * A leaf activation is decidable when every active Pack's routes are
 * established and nothing is wrong with the subject itself. A problem about
 * an unrelated extension does not block it.
 */
const requireDecidableProposal = (
  proposal: {
    readonly before: DesiredStateGraph;
    readonly after: DesiredStateGraph;
  },
  subject: { readonly type: ExtensionType; readonly name: string },
) => {
  const routes = unresolvedPackRoutes(proposal.after);
  const problems = [
    ...problemsAffectingSubject(proposal.before, subject),
    ...problemsAffectingSubject(proposal.after, subject),
  ];
  if (routes.length === 0 && problems.length === 0) return Effect.void;
  return installRefused({
    category: "conflict",
    detail: `Activation of ${subject.type} ${subject.name} requires decidable desired state: ${[
      ...(routes.length === 0 ? [] : [unresolvedPackRoutesText(routes)]),
      ...(problems.length === 0 ? [] : [desiredStateProblemsText(problems)]),
    ].join("; ")}`,
    suggestions: [
      { description: "Inspect workspace facts", invocation: { command: ["lint"], arguments: [] } },
    ],
  });
};

/** One file may serve several clients. Keep the first change and all of its readers. */
const distinctTargets = (
  targets: ReadonlyArray<JobStepArtifactTarget>,
): ReadonlyArray<JobStepArtifactTarget> => {
  const byPath = new Map<string, JobStepArtifactTarget>();
  for (const target of targets) {
    const first = byPath.get(target.path);
    if (first === undefined) byPath.set(target.path, target);
    else if (target.agentIds !== undefined) {
      byPath.set(target.path, {
        ...first,
        agentIds: [...new Set([...(first.agentIds ?? []), ...target.agentIds])],
      });
    }
  }
  return [...byPath.values()];
};

/** The artifact with every target the realized steps observed, once. */
const withObservedTargets = (
  artifact: JobStepArtifact,
  observed: ReadonlyArray<JobStepArtifact>,
): JobStepArtifact => {
  const targets = distinctTargets([
    ...(artifact.targets ?? []),
    ...observed.flatMap((entry) => entry.targets ?? []),
  ]);
  return {
    ...artifact,
    fileCount: targets.length,
    targets,
    nativeLocations: combineNativeLocationOutcomes([
      ...(artifact.nativeLocations ?? []),
      ...observed.flatMap((entry) => entry.nativeLocations ?? []),
    ]),
  };
};

/** What the plan says the change touches: the preference, and every projection it moves. */
const activationArtifact = (
  scope: WorkspaceScope,
  realization: ActivationRealization,
  references: ReadonlyArray<JobStepArtifactReference>,
  agentOutputStatuses: ReadonlyArray<AgentOutputStatus>,
): JobStepArtifact => {
  const materialized = Option.match(realization.materialization, {
    onNone: (): ReadonlyArray<JobStepArtifactTarget> => [],
    onSome: (collected) => collected.steps.flatMap((step) => step.artifact?.targets ?? []),
  });
  const projected = agentOutputStatuses.flatMap((outcome): ReadonlyArray<JobStepArtifactTarget> =>
    outcome.outcome === "projected" && outcome.path !== undefined
      ? [{ path: outcome.path, change: "updated", agentIds: [outcome.agentId] }]
      : [],
  );
  const retired = Option.match(realization.retirement, {
    onNone: (): ReadonlyArray<JobStepArtifactTarget> => [],
    onSome: (step) => step.artifact?.targets ?? [],
  });
  const targets = distinctTargets([
    { path: settingsDisplayPath(scope), change: "updated" },
    ...materialized,
    ...projected,
    ...retired,
  ]);
  return {
    path: settingsDisplayPath(scope),
    scope,
    change: "updated",
    fileCount: targets.length,
    targets,
    nativeLocations: combineNativeLocationOutcomes([
      ...realization.nativeWithdrawals,
      ...realization.projectionNativeLocations,
      ...Option.match(realization.materialization, {
        onNone: () => [],
        onSome: (collected) =>
          collected.steps.flatMap((step) => step.artifact?.nativeLocations ?? []),
      }),
      ...Option.match(realization.retirement, {
        onNone: () => [],
        onSome: (step) => step.artifact?.nativeLocations ?? [],
      }),
    ]),
    references: [
      ...references,
      ...Option.match(realization.retirement, {
        onNone: (): ReadonlyArray<JobStepArtifactReference> => [],
        onSome: (step) => step.artifact?.references ?? [],
      }),
    ],
  };
};

/** The first materialize step the plan cannot run, as the refusal it names. */
const blockedMaterialization = (
  realization: ActivationRealization,
): Option.Option<OperationRefused> =>
  Option.orElse(Option.fromUndefinedOr(realization.projectionFailure), () =>
    Option.flatMap(realization.materialization, (collected) =>
      Option.map(
        Option.fromUndefinedOr(collected.steps.find((step) => step.readiness === "error")),
        (step) =>
          installRefused({
            category: "conflict",
            detail: step.readiness === "error" ? step.errorMessage : "Activation cannot proceed",
          }),
      ),
    ),
  );

// -----------------------------------------------------------------------------
// prepare
// -----------------------------------------------------------------------------

/** The gate every shared instruction-surface writer passes before it can write. */
const instructionGate = instructionReadiness.pipe(
  Effect.map(
    Option.map((failure) =>
      installRefused({
        category: "conflict",
        detail: instructionReadinessDetail(failure),
        cause: failure,
      }),
    ),
  ),
);

const conflictFrom = (detail: string) => (cause: SyncPolicyFailure) =>
  installRefused({
    category: "conflict",
    detail:
      cause instanceof McpSharedTargetConflict
        ? cause.reason
        : cause instanceof McpConfigInvalid
          ? cause.detail
          : detail,
    cause,
  });

/**
 * Settle a leaf activation: the graph decides whether the request changes
 * anything, and the recipe decides how the resulting graph is realized.
 */
type RealizationPreparer<R> = (args: {
  readonly proposal: DesiredStateProposal;
  readonly subjects: ReadonlyArray<DesiredExtensionNode>;
  readonly selection: SyncSelection;
  readonly adapter: StepFailureConversionService;
  readonly retireUnreachable: boolean;
  /** The subject's usable observation from settling, for a tree this phase judges again. */
  readonly settledSubject?: AcceptedCanonicalObservation;
}) => Effect.Effect<ActivationRealization & RealizationVerification, SyncPolicyFailure, R>;

const settleLeaf = <R>(
  request: SetActivationRequest,
  adapter: StepFailureConversionService,
  prepareRealization: RealizationPreparer<R>,
) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;

    const scope = location.scope;
    const name = request.name;
    const current = findNode(yield* DesiredStateReader.graph, request.type, name);
    if (current === undefined) return yield* notHeld(request, name);
    const proposal = yield* proposeDesiredState([
      { kind: "activation", type: request.type, name, enabled: request.enabled },
    ]);
    yield* requireDecidableProposal(proposal, { type: request.type, name });
    // Enabling an MCP connection always re-projects it, so an agent whose native
    // entry drifted is brought back even when desired state already agrees.
    const reprojects = request.type === "mcp-server" && request.enabled;
    if (current.enabled === request.enabled && !reprojects) return alreadySettled(request, name);
    // Retain the observation's distinction between absent content and present
    // drift. Activation never authorizes replacement of acquired bytes.
    const capture =
      request.enabled && current.authority !== "inline"
        ? yield* request.type === "hook" && (yield* HookManager).agentOutputStatuses !== undefined
            ? observeDesiredCanonicalCapturing(current).pipe(
                workspaceContentQuery("capture"),
                Effect.withSpan("SetActivation.captureHookContributor"),
              )
            : observeDesiredCanonicalCapturing(current)
        : undefined;
    const canonical = capture?.observed;
    const conflict = canonical === undefined ? undefined : acceptedPackageConflict(canonical);
    const refusal =
      canonical !== undefined && canonical.observation.status !== "usable"
        ? Option.some(
            conflict !== undefined
              ? installRefused({ category: "conflict", detail: conflict })
              : installRefused({
                  category: "not_found",
                  detail: `Accepted ${request.type} content for "${name}" is not usable`,
                  suggestions: [
                    {
                      description: `Restore the accepted ${request.type} content before enabling it.`,
                      invocation: { command: ["sync"], arguments: [] },
                    },
                  ],
                }),
          )
        : Option.none<OperationRefused>();
    const subject = findNode(proposal.after, request.type, name);
    if (subject === undefined) {
      return yield* installRefused({
        category: "internal",
        detail: `Desired ${request.type} "${name}" left the graph while settling its activation`,
      });
    }
    const gate =
      request.type === "rule" || request.type === "knowledge"
        ? yield* instructionGate
        : Option.none<OperationRefused>();
    // Step collection may take settlement's observation of a subject whose
    // tree this phase judges again: a Hook's projected outcomes below select
    // it, and the shared projection exposure selects an installed Rule or
    // Knowledge subject again. Every other type keeps step collection's own
    // observation.
    const rejudged =
      request.type === "rule" ||
      request.type === "knowledge" ||
      (request.type === "hook" && (yield* HookManager).agentOutputStatuses !== undefined);
    const settledSubject =
      canonical?.observation.status === "usable" && rejudged ? canonical : undefined;
    const realization: ActivationRealization =
      Option.isSome(refusal) || Option.isSome(gate)
        ? {
            proposal,
            enabled: request.enabled,
            subjects: [subject],
            hookWithdrawals: [],
            nativeWithdrawals: [],
            projectionExposureRefs: [],
            projectionNativeLocations: [],
            materialization: Option.none(),
            retirement: Option.none(),
          }
        : yield* prepareRealization({
            proposal,
            subjects: [subject],
            selection: {
              target: Option.none(),
              types: [],
              subjects: [{ type: request.type, name }],
            },
            adapter,
            retireUnreachable: false,
            ...(settledSubject === undefined ? {} : { settledSubject }),
          }).pipe(Effect.mapError(conflictFrom(`Cannot prepare ${request.type} activation`)));
    const agentOutputStatuses = yield* Effect.gen(function* () {
      if (
        request.type === "subagent" &&
        request.enabled &&
        Option.isSome(realization.materialization)
      ) {
        return realization.materialization.value.steps.flatMap(
          (step) => step.agentOutputStatuses ?? [],
        );
      }
      if (request.type === "mcp-server" && request.enabled) {
        const mcp = yield* McpConnectionManager;
        return yield* mcp.agentOutputStatuses("projected", proposal.after, { names: [name] });
      }
      if (request.type === "hook" && request.enabled) {
        const hook = yield* HookManager;
        if (hook.agentOutputStatuses !== undefined) {
          // Executable contributors must still match the accepted tree at projection.
          const projected = yield* hook.agentOutputStatuses("projected", proposal.after).pipe(
            workspaceContentQuery("revalidate"),
            Effect.withSpan("SetActivation.confirmHookContributors", {
              attributes:
                canonical?.observation.path === undefined
                  ? {}
                  : { "axm.hook.contributor-root": canonical.observation.path },
            }),
          );
          return projected.filter((outcome) => outcome.name === name);
        }
      }
      return [];
    });
    // Reuse the manifest this candidate observed. An authored connection has
    // no external-package approval prompt, but its preview still needs a destination.
    const connectionReview = yield* Effect.gen(function* () {
      if (!reprojects || Option.isSome(refusal)) return undefined;
      const entry = (yield* (yield* SettingsReader).entries("mcp-server"))[name];
      if (entry?.connection !== undefined)
        return describeMcpConnection(entry.connection, entry.auth);
      const root = canonical?.observation.path;
      if (root === undefined) return undefined;
      if (entry?.nativeComponent !== undefined) {
        const definition = yield* readPluginMcpDefinition(root, entry.nativeComponent).pipe(
          Effect.mapError(conflictFrom("Cannot review the plugin MCP connection")),
        );
        return definition.kind === "remote"
          ? describeMcpConnection(definition, undefined)
          : undefined;
      }
      const manifest = capturedManifestFor(yield* Path.Path, capture?.manifest, root, "mcp-server");
      if (Option.isNone(manifest)) return undefined;
      const invocation = resolveMcpInvocation({ manifest: manifest.value, ...entry });
      return invocation._tag === "resolved"
        ? describeMcpConnection(invocation.connection, entry?.auth, {
            manifest: manifest.value,
            selector: invocation.distribution,
          })
        : undefined;
    });
    return {
      _tag: "SetActivation",
      ...(connectionReview === undefined
        ? {}
        : {
            connectionReview: [
              ...connectionReview.details,
              ...(connectionReview.references.length === 0
                ? []
                : [`Inputs: ${[...new Set(connectionReview.references)].join(", ")}`]),
              `Clients: ${
                agentOutputStatuses
                  .filter((o) => o.outcome === "projected")
                  .map((o) => o.agentId)
                  .join(", ") || "none"
              }`,
            ].join("\n"),
          }),
      type: request.type,
      name,
      enabled: request.enabled,
      scope,
      artifact: activationArtifact(scope, realization, [], agentOutputStatuses),
      realization,
      blocked: Option.orElse(gate, () => blockedMaterialization(realization)),
      refusal,
      warning: Option.none(),
      agentOutputStatuses,
    } satisfies SettledActivation;
  }).pipe(Effect.withSpan("SetActivation.settleLeaf"));

/**
 * Settle a Pack activation: enabling realizes every member the Pack
 * contributes; disabling withdraws the members that lose their last active
 * origin and retires the acquired content nothing reaches any more.
 */
const settlePack = <R>(
  request: SetActivationRequest,
  adapter: StepFailureConversionService,
  prepareRealization: RealizationPreparer<R>,
) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const path = yield* Path.Path;
    const scope = location.scope;
    const configured = yield* settings.entries("pack");
    const entry = configured[request.name];
    if (entry === undefined) return yield* notHeld(request, request.name);
    if (entry.enabled === request.enabled) return alreadySettled(request, request.name);
    const proposal = yield* proposeDesiredState([
      { kind: "activation", type: "pack", name: request.name, enabled: request.enabled },
    ]).pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "conflict",
          detail: "Cannot derive Pack activation",
          cause,
        }),
      ),
    );
    // Every other active Pack's routes must be established, and enabling
    // this Pack needs its own membership known; disabling it never does.
    const unresolved = [
      ...unresolvedPackRoutes(proposal.before).filter(
        (membership) => membership.settingsName !== request.name,
      ),
      ...unresolvedPackRoutes(proposal.after),
    ];
    if (unresolved.length > 0) {
      return yield* installRefused({
        category: "conflict",
        detail: `Cannot ${request.enabled ? "enable" : "disable"} the pack while desired state is unresolved: ${unresolvedPackRoutesText(unresolved)}`,
        suggestions: [
          {
            description: "Inspect workspace facts",
            invocation: { command: ["lint"], arguments: [] },
          },
        ],
      });
    }
    const packNode = findNode(proposal.before, "pack", request.name);
    if (packNode === undefined) {
      return yield* installRefused({
        category: "not_found",
        detail: `Pack "${request.name}" was not found`,
      });
    }
    // Enabling a Pack adds its members to desired state, so it passes the
    // same constraint gate every other change to a desired member passes.
    const conflicts = request.enabled
      ? relevantPackConstraintProblems({
          graph: proposal.after,
          prospectivePacks: [],
          selectedNames: new Set([request.name]),
        })
      : [];
    if (conflicts.length > 0) {
      return yield* installRefused({
        category: "conflict",
        detail: `Cannot enable the pack: configured constraints are unsatisfiable: ${desiredStateProblemsText(conflicts)}`,
        recover: "Change the direct declaration or the Pack that requires a version outside it",
      });
    }
    const identity = desiredPackageKey(packNode.identity);
    const contributesTo = (node: DesiredExtensionNode): boolean =>
      node.origins.some((origin) => origin.type === "pack" && origin.pack.fqn === identity);
    // The graph decides which members the change moves: enabling moves every
    // member the Pack contributes; disabling moves the members that are
    // active now and not once the route is withdrawn.
    const members = request.enabled
      ? proposal.after.nodes.filter((node) => node.type !== "pack" && contributesTo(node))
      : proposal.before.nodes.filter(
          (node) =>
            node.type !== "pack" &&
            node.enabled &&
            contributesTo(node) &&
            findNode(proposal.after, node.type, node.name)?.enabled !== true,
        );
    const gate = members.some(
      (node) => node.type === "rule" || node.type === "hook" || node.type === "knowledge",
    )
      ? yield* instructionGate
      : Option.none<OperationRefused>();
    const { retiredTree, ...realization } = yield* prepareRealization({
      proposal,
      subjects: members,
      selection: { target: Option.some(identity), types: [] },
      adapter,
      retireUnreachable: !request.enabled,
    }).pipe(
      Effect.mapError(
        conflictFrom(
          request.enabled
            ? "Cannot prepare Pack member realization"
            : "Cannot verify Pack member retirement",
        ),
      ),
    );
    const retirementTargets = Option.match(realization.retirement, {
      onNone: (): ReadonlyArray<JobStepArtifactTarget> => [],
      onSome: (step) => step.artifact?.targets ?? [],
    });
    const blocked = Option.orElse(gate, () => blockedMaterialization(realization));
    // Disabling withdraws execution from the members, and describing a ready
    // step's withdrawal of native registrations from a member judges that
    // member's tree again later in this phase. A kept member's retained
    // reference then takes the digest the retirement verified for its tree.
    const withdrawalArtifact = activationArtifact(scope, realization, [], []);
    const verifiedTree = (node: DesiredExtensionNode) =>
      Effect.gen(function* () {
        if (retiredTree === undefined || request.enabled || Option.isSome(blocked))
          return undefined;
        const accepted = yield* LockfileReader.acceptedEntry(node.type, node.name);
        if (Option.isNone(accepted)) return undefined;
        const tree = retiredTree(node.type, accepted.value);
        if (tree === undefined) return undefined;
        const judged = yield* executionWithdrawalJudgedRoot(
          { type: node.type, name: node.name },
          withdrawalArtifact,
        );
        return Option.isSome(judged) && judged.value === tree.root ? tree : undefined;
      }).pipe(Effect.orElseSucceed(() => undefined));
    // A retired member's canonical root is the retirement's target and is not
    // reported as retained, so its content is not observed again.
    const retainedReferences = (yield* Effect.forEach(members, (node) =>
      Effect.flatMap(verifiedTree(node), (tree) =>
        acceptedCanonicalObservationOfKeptRoot(
          { type: node.type, name: node.name },
          (root) =>
            retirementTargets.some(
              (target) => target.path === path.relative(location.baseDir, root),
            ),
          tree,
        ),
      ).pipe(
        Effect.map((kept): ReadonlyArray<JobStepArtifactReference> =>
          Option.match(kept, {
            onNone: () => [],
            onSome: ({ path: root, observed }) => [
              {
                path: path.relative(location.baseDir, root),
                state: observed.observation.status === "usable" ? "retained" : "unknown",
                reason: "canonical content retained",
              },
            ],
          }),
        ),
      ),
    )).flat();
    return {
      _tag: "SetActivation",
      type: "pack",
      name: request.name,
      enabled: request.enabled,
      scope,
      artifact: activationArtifact(scope, realization, retainedReferences, []),
      realization,
      blocked,
      refusal: Option.none(),
      warning: Option.none(),
      agentOutputStatuses: [],
    } satisfies SettledActivation;
  });

/**
 * Settle an activation request into the change it makes.
 *
 * A request the workspace already satisfies settles as `Unchanged` rather
 * than as an empty plan, so repeating a command reports what is true instead
 * of offering to do nothing. A request naming a subject the workspace does
 * not hold fails with the type's own recovery route.
 */
const settleActivation = <R>(
  request: SetActivationRequest,
  prepareRealization: RealizationPreparer<R>,
) =>
  Effect.gen(function* () {
    const adapter = yield* StepFailureConversion;
    const name = yield* resolveInstalledIdentifierNameOrInput({
      input: request.name,
      resourceType: request.type,
    });
    const resolved = { ...request, name };
    return request.type === "pack"
      ? yield* settlePack(resolved, adapter, prepareRealization)
      : yield* settleLeaf(resolved, adapter, prepareRealization);
  });

// -----------------------------------------------------------------------------
// previewOrApply
// -----------------------------------------------------------------------------

/**
 * The Pack graph after the change must say what the change claimed: the Pack
 * carries its new activation, and every member the change deactivated is
 * inactive. Validated inside the transaction, so a graph that disagrees is
 * restored rather than committed.
 */
const validatePackActivation = (candidate: {
  readonly name: string;
  readonly enabled: boolean;
  readonly members: ReadonlyArray<DesiredExtensionNode>;
}): Effect.Effect<void, KernelFailure, DesiredStateReader> =>
  Effect.gen(function* () {
    const graph = yield* DesiredStateReader.graph;
    const packNode = findNode(graph, "pack", candidate.name);
    if (packNode === undefined || packNode.enabled !== candidate.enabled) {
      return yield* installRefused({
        category: "conflict",
        detail: `Pack "${candidate.name}" did not reach the ${
          candidate.enabled ? "enabled" : "disabled"
        } state`,
      });
    }
    if (candidate.enabled) return;
    const stillActive = candidate.members.filter(
      (member) => findNode(graph, member.type, member.name)?.enabled === true,
    );
    if (stillActive.length > 0) {
      return yield* installRefused({
        category: "conflict",
        detail: `Disabling "${candidate.name}" left members active: ${stillActive
          .map((member) => `${member.type} ${member.name}`)
          .join(", ")}`,
      });
    }
  });

/**
 * The step for a settled change: the preference, the projections it moves,
 * and any instruction file they share, inside one transaction.
 */
const activationStep = (candidate: SettledActivation): PlannedJobStep<ActivationRequirements> => {
  if (Option.isSome(candidate.blocked)) {
    return {
      key: `${candidate.type}:${candidate.name}`,
      label: candidate.name,
      readiness: "error",
      errorMessage: candidate.blocked.value.detail ?? "Activation cannot proceed",
    };
  }
  const { artifact, realization } = candidate;
  const transition = realizeActivation(realization);
  return {
    key: `${candidate.type}:${candidate.name}`,
    label: candidate.name,
    readiness: "ready",
    artifact,
    ...(candidate.agentOutputStatuses.length === 0
      ? {}
      : { agentOutputStatuses: candidate.agentOutputStatuses }),
    exposureRefs: [
      ...realization.projectionExposureRefs,
      ...Option.match(realization.materialization, {
        onNone: () => [],
        onSome: (collected) => collected.steps.flatMap((step) => step.exposureRefs ?? []),
      }),
    ],
    executionPreferences: Option.match(realization.materialization, {
      onNone: () => [],
      onSome: (collected) => collected.steps.flatMap((step) => step.executionPreferences ?? []),
    }),
    packageSources: Option.match(realization.materialization, {
      onNone: () => [],
      onSome: (collected) => collected.steps.flatMap((step) => step.packageSources ?? []),
    }),
    run: Effect.gen(function* () {
      if (Option.isSome(candidate.refusal)) return yield* candidate.refusal.value;
      const realized = yield* runWorkspaceTransaction({
        transition,
        validate: () =>
          candidate.type === "pack"
            ? validatePackActivation({
                name: candidate.name,
                enabled: candidate.enabled,
                members: realization.subjects,
              })
            : Effect.void,
      });
      return {
        result: "success",
        message: `${candidate.enabled ? "Enabled" : "Disabled"} ${candidate.name}`,
        artifact: withObservedTargets(artifact, realized.artifacts),
        ...(realized.warnings.length === 0 ? {} : { warnings: realized.warnings }),
      } satisfies JobStepResult;
    }).pipe(withAdaptedStepFailures),
  };
};

/**
 * Preview or apply a settled activation. The whole change — the preference,
 * the projections it implies, and any instruction file it shares — runs in
 * one workspace transaction, so a projection that cannot be written never
 * leaves the preference recorded.
 */
const prepareActivationExecution = (candidate: SettledActivation) =>
  Effect.gen(function* () {
    const plan: Plan<ActivationRequirements> = {
      _tag: "Plan",
      name: `${candidate.enabled ? "Enable" : "Disable"} ${PLAN_SUBJECT[candidate.type]}`,
      description: Option.fromUndefinedOr(
        candidate.type === "pack"
          ? ["Locked versions stay unchanged.", candidate.connectionReview]
              .filter(Boolean)
              .join("\n")
          : candidate.connectionReview,
      ),
      presentation: {
        verb: candidate.enabled
          ? { imperative: "enable", past: "Enabled", gerund: "Enabling" }
          : { imperative: "disable", past: "Disabled", gerund: "Disabling" },
        subject: workspaceSubjectNoun(candidate.type),
      },
      jobs: [{ concurrency: 1, steps: [activationStep(candidate)] }],
      ...Option.match(candidate.realization.materialization, {
        onNone: () => ({}),
        onSome: ({ releaseAge }) => ({ releaseAge }),
      }),
    };
    // Every activation moves exactly one extension to one desired state, so
    // the resolution projects that operation's agent output statuses
    // before the change and verifies them after it.
    const agentOutputOperations: ReadonlyArray<AgentOutputOperation> = [
      {
        extensionType: candidate.type,
        name: candidate.name,
        plannedState: candidate.enabled ? "enabled" : "disabled",
      },
    ];
    const prepared = yield* prepareExecutionCandidate(plan, {
      agentOutputOperations,
      executionWithdrawals: candidate.enabled ? [] : candidate.realization.subjects,
    });
    return { ...candidate, execution: prepared };
  });

export interface ActivationCandidate extends SettledActivation {
  readonly execution: ExecutionCandidate<ActivationRequirements>;
}

const prepareActivation = <R>(
  request: SetActivationRequest,
  prepareRealization: RealizationPreparer<R>,
): Effect.Effect<
  ActivationCandidate | ActivationUnchanged,
  ActivationFailure | PlanResolutionFailure,
  ActivationRequirements | R
> =>
  Effect.gen(function* () {
    const candidate = yield* settleActivation(request, prepareRealization);
    if (candidate._tag === "Unchanged") return candidate;
    return yield* prepareActivationExecution(candidate);
  }).pipe(prepareWorkspaceRead("observations"));

const previewOrApplyActivation = (
  candidate: ActivationCandidate,
  execution: PlanExecution,
): Effect.Effect<
  OperationResult<void>,
  PlanResolutionFailure,
  ActivationRequirements | PlanSources
> => resolveExecutionCandidate(candidate.execution, execution);

/**
 * Plan activation of an installed extension, including release-age checks for any
 * acquisition. Handle `Unchanged` before passing a candidate to `previewOrApply`. Resolution
 * failures and invalid targets fail preparation.
 *
 * @example
 * ```ts
 * import { EnableExtension } from "@agentxm/workspace-features/lifecycle"
 * const plan = EnableExtension.prepare({ type: "skill", name: "review" })
 * ```
 */
export const EnableExtension = {
  prepare: (
    request: EnableExtensionRequest,
  ): Effect.Effect<
    ActivationCandidate | ActivationUnchanged,
    ActivationFailure | PlanResolutionFailure,
    ActivationRequirements | ReleaseAgePosture
  > => prepareActivation({ ...request, enabled: true }, prepareEnabledRealization),
  previewOrApply: previewOrApplyActivation,
} as const;

/**
 * Plan withdrawal of an installed extension from its agents. A satisfied request returns
 * `Unchanged`. Only a prepared candidate can be previewed or applied. Target and planning
 * failures propagate without acquiring a release.
 *
 * @example
 * ```ts
 * import { DisableExtension } from "@agentxm/workspace-features/lifecycle"
 * const plan = DisableExtension.prepare({ type: "skill", name: "review" })
 * ```
 */
export const DisableExtension = {
  prepare: (
    request: DisableExtensionRequest,
  ): Effect.Effect<
    ActivationCandidate | ActivationUnchanged,
    ActivationFailure | PlanResolutionFailure,
    ActivationRequirements
  > => prepareActivation({ ...request, enabled: false }, prepareDisabledRealization),
  previewOrApply: previewOrApplyActivation,
} as const;
