import {
  collectSkillAcquisitions,
  settledSkillAcquisitions,
  type InstalledSkill,
  type SkillAcquisitionCandidate,
} from "../skill-acquisitions.js";
/**
 * Advancing what the workspace already accepted.
 *
 * Update is one use case with two shapes of request. A person can name one
 * extension by its Registry identity, or ask the workspace to sweep every
 * configured entry — optionally narrowed to one type, or to a selection of
 * installed names. Both shapes answer the same question: within the intent
 * the workspace recorded, is there a newer version its source is willing to
 * offer, and may this workspace accept it?
 *
 * Everything that decides the answer lives here. A named update is classified
 * against the desired graph first, so a refusal is reported before any
 * Registry is contacted: an extension the workspace never asked for is not
 * installed on its behalf, a Pack-owned member is not forked into direct
 * intent, and a bundled or workspace-authored source is never replaced from
 * the Registry. A sweep resolves each configured entry independently, so one
 * unreachable source blocks one unit rather than the operation.
 *
 * `prepare` settles all of it and writes nothing: it produces either a frozen
 * execution candidate or the settled reason there is nothing to execute.
 * `previewOrApply` resolves that same candidate, so the preview a person
 * reads and the apply that follows describe one decision.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type * as Config from "effect/Config";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import type { RegistryClientFactory } from "@agentxm/registry-client";

import {
  HookManager,
  KnowledgeManager,
  McpServerManager,
  PackManager,
  RuleManager,
  SkillManager,
  SubagentManager,
} from "@agentxm/workspace-kernel/materialization";
import {
  parseSourceQualifiedRegistrySourcePatternParts,
  decodeExtensionNameSync,
} from "@agentxm/extension-model/unstable/extensions";
import type {
  ReleaseAgeEvaluation,
  ReleaseAgeEvidence,
} from "@agentxm/extension-model/unstable/extensions/release-age";
import {
  decodeVersionRangeSync,
  normalizeVersionRequest,
  versionSatisfiesRequest,
  type VersionRange,
} from "@agentxm/extension-model/unstable/version-constraints";
import {
  ReleaseAgePosture,
  acceptedPackDependencyResolver,
  acceptedConfiguredResolution,
  requireAcceptedRegistryContent,
  makeConfiguredReleaseAgeEvaluation,
  normalizeReleaseAgeRecords,
  releaseAgeRecord,
  releaseAgeRecords,
  resolveTargetedUpdateContext,
  type ExtensionResolutionFailed,
  type HeldReleasePolicy,
  type TargetedUpdateContext,
  type TargetedUpdatePublicContext,
} from "@agentxm/workspace-kernel/resolution";
import {
  type ReleaseAgeOperationEvidence,
  makeOperationResolution,
  operationPresentation,
  type CandidateFingerprintFailed,
  type StaleExecutionCandidate,
  type ConfiguredAgentOperation,
  type OperationResolution,
  type Plan,
  type PlanExecution,
  OperationRefused,
  installRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  SourceHostProviders,
  WorkspaceCatalog,
  resolveSource,
  type SourceResolutionFailure,
} from "@agentxm/workspace-kernel/sources";
import {
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
} from "@agentxm/workspace-kernel/planning";
import {
  desiredStateSettled,
  withWorkspaceReadView,
  DesiredStateReader,
  WorkspaceRecords,
  acceptedResolutionRef,
  usableAcceptedCanonical,
  type AcceptedCanonicalRefError,
  type ConfiguredAgentOutcomesProvider,
  type DesiredStateGraph,
  type LockfileValidationError,
  desiredPackageKey,
  WorkspaceLocation,
} from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceTransactionScope } from "@agentxm/workspace-kernel/settlement";

import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";

import {
  StepFailureConversion,
  type InstallStepRequirements,
  buildPackMemberStep,
  type PackMemberRef,
  nameFromLabel,
  observeSettledInstalls,
  settledInstallsStillCurrent,
  type SettledInstall,
  type SettledInstalls,
} from "@agentxm/workspace-kernel/reconciliation";
import type { PrepareInstallRequirements } from "../install/vocabulary.js";
import { prepareAcquisitionPlan } from "../prepare-acquisition-plan.js";
import { planHookInstall } from "@agentxm/extension-kinds/hooks";
import { planKnowledgeInstall } from "@agentxm/extension-kinds/knowledge";
import {
  planMcpServerInstall,
  settleMcpSourceIdentityFor,
} from "@agentxm/extension-kinds/mcp-connections";
import { planPackInstall } from "@agentxm/extension-kinds/packs";
import { planRuleInstall } from "@agentxm/extension-kinds/instructions";
import { planSkillInstall } from "@agentxm/extension-kinds/skills";
import { planSubagentInstall } from "@agentxm/extension-kinds/subagents";
import { blockerClass, blockerDetail, staleOutputContext } from "./blockers.js";
import { buildWorkspaceUpdatePlan, type WorkspaceUpdatableType } from "./configured.js";
import { resolveConfiguredUpdateSelection, type ConfiguredUpdateSelector } from "./selector.js";
import { resolveRootUpdateIntent, type RootUpdateIntent } from "./root-request.js";
import { wrapTargetedUpdatePlan } from "./targeted-plan.js";

// -----------------------------------------------------------------------------
// Request
// -----------------------------------------------------------------------------

/** Advance one extension the person named by its Registry identity. */
interface TargetedUpdateRequest {
  readonly kind: "targeted";
  readonly reinstall?: boolean;
  /** The Registry FQN, optionally carrying a version range. */
  readonly source: string;
  /** Whether prompts may be asked while the plan is built. */
  readonly nonInteractive: boolean;
}

/** Sweep the configured entries, optionally narrowed by type and selection. */
interface ConfiguredUpdateRequest {
  readonly kind: "configured";
  readonly reinstall?: boolean;
  /** Restrict the sweep to one extension type. */
  readonly type: Option.Option<WorkspaceUpdatableType>;
  /**
   * A selector to resolve against the type's configured entries; omit to
   * sweep every entry. Resolving it is part of settling the request, so a
   * selector that matches nothing settles as nothing to advance.
   */
  readonly selector?: ConfiguredUpdateSelector;
  readonly planName: string;
  readonly planDescription: Option.Option<string>;
  readonly nonInteractive: boolean;
}

/** Everything `axm update` and every `<type> update` can ask for. */
export type UpdateRequest = TargetedUpdateRequest | ConfiguredUpdateRequest;

// -----------------------------------------------------------------------------
// Candidate
// -----------------------------------------------------------------------------

/** What every step in an update may require when it runs. */
type UpdateRequirements = InstallStepRequirements;

/** The seven manager services a planned update may reach for. */
type UpdateManagers =
  | SkillManager
  | SubagentManager
  | RuleManager
  | HookManager
  | KnowledgeManager
  | McpServerManager
  | PackManager;

/** What an update outcome is about: one extension type, or several. */
export type UpdateSubjectType = WorkspaceUpdatableType | "mixed";

/** A settled update that has work to execute. */
interface PlannedUpdateCandidate {
  readonly outcome: "planned";
  readonly skillCandidates: ReadonlyArray<SkillAcquisitionCandidate>;
  /** The type this advance is about, or `mixed` when a sweep spans types. */
  readonly subjectType: UpdateSubjectType;
  readonly execution: ExecutionCandidate<UpdateRequirements>;
  /**
   * The installed names a sweep's selector resolved to; absent when the sweep
   * was not narrowed. A rerun that must reproduce this exact settlement names
   * these rather than the selector that found them.
   */
  readonly selectedNames?: ReadonlyArray<string>;
  /** Release-age evidence resolution collected before the plan existed. */
  readonly releaseAge?: ReleaseAgeOperationEvidence;
  /** The ownership context a targeted update was classified against. */
  readonly targetedContext?: TargetedUpdatePublicContext;
  readonly fingerprintedContext?: TargetedUpdateContext;
  /** Entries a sweep planned as settled steps and reports already current. */
  readonly settled?: SettledUpdateEntries;
}

/**
 * The entries a sweep found already current, which validation under the
 * workspace lock observes again before anything is applied.
 */
interface SettledUpdateEntries {
  readonly entries: ReadonlyArray<SettledInstall>;
  /**
   * The candidate materials that observation reads: the settings, the
   * lockfile, and each entry's canonical package and native output.
   */
  readonly materialPaths: ReadonlyArray<string>;
}

/** A settled update that is refused, with the fact that refuses it. */
interface BlockedUpdateCandidate {
  readonly outcome: "blocked";
  readonly name: string;
  readonly detail: string;
  readonly subject: string;
  readonly subjectType: WorkspaceUpdatableType;
  readonly blockingClass: ReturnType<typeof blockerClass>;
  /** The classified blocker, which the application renders recovery from. */
  readonly reference?: string;
  readonly releaseAge?: ReleaseAgeOperationEvidence;
  readonly targetedContext?: TargetedUpdatePublicContext;
}

/** A settled update whose current version is preserved by release-age policy. */
interface PreservedUpdateCandidate {
  readonly outcome: "preserved";
  readonly name: string;
  readonly description: string;
  readonly subjectType: WorkspaceUpdatableType;
  readonly releaseAge: ReleaseAgeOperationEvidence;
  readonly targetedContext?: TargetedUpdatePublicContext;
}

/** A settled sweep that found nothing configured to advance. */
export interface NothingConfiguredUpdateCandidate {
  readonly outcome: "nothing-configured";
  readonly message: string;
  readonly subjectType: UpdateSubjectType;
  readonly planDescription: Option.Option<string>;
}

/**
 * A settled update: every decision is made and nothing is written. Three of
 * the four shapes carry no plan because there is nothing to execute — the
 * reason itself is the outcome.
 */
export type UpdateCandidate =
  | PlannedUpdateCandidate
  | BlockedUpdateCandidate
  | PreservedUpdateCandidate
  | NothingConfiguredUpdateCandidate;

/**
 * Every failure settling an update can surface before anything is written:
 * the feature's own refusal and the fingerprint a frozen candidate could not
 * take; the resolution policy's refusal of a named or configured entry;
 * whatever routing a declared source locator and reaching its Registry
 * surfaced; everything reading settings, the lockfile, and the accepted
 * canonical resolution behind one entry can produce; and the lockfile-health
 * probe an update consults before it decides anything.
 */
type UpdateFailure =
  | Config.ConfigError
  | OperationRefused
  | CandidateFingerprintFailed
  | StaleExecutionCandidate
  | ExtensionResolutionFailed
  | SourceResolutionFailure
  | AcceptedCanonicalRefError
  | LockfileValidationError;

/** Everything settling an update reads before it freezes a candidate. */
type PrepareUpdateRequirements =
  | PrepareInstallRequirements
  | UpdateRequirements
  | UpdateManagers
  | ConfiguredAgentOutcomesProvider
  | StepFailureConversion
  | FileSystem.FileSystem
  | Path.Path
  | RegistryClientFactory
  | Scope.Scope
  | ReleaseAgePosture
  | SourceHostProviders
  | WorkspaceCatalog
  | WorkspaceRecords
  | WorkspaceTransactionScope;

// -----------------------------------------------------------------------------
// Release-age evidence
// -----------------------------------------------------------------------------

const updatePresentation = (type: WorkspaceUpdatableType) =>
  operationPresentation({ imperative: "update", past: "Updated", gerund: "Updating" }, type);

/** The subject every release-age record about one targeted update names. */
const releaseAgeSubject = (intent: RootUpdateIntent, currentVersion?: string) => ({
  target: intent.target,
  requestedRange: Option.getOrUndefined(intent.versionRange),
  currentVersion,
});

/**
 * A targeted update preserves already accepted, usable desired state when
 * the minimum release age holds back every eligible release, and otherwise
 * stops without writing.
 */
const TARGETED_UPDATE_HELD_RELEASE_POLICY: HeldReleasePolicy = "preserve-or-block";

// -----------------------------------------------------------------------------
// Desired-state facts a targeted update is decided against
// -----------------------------------------------------------------------------

const desiredNodeForIntent = (graph: DesiredStateGraph, intent: RootUpdateIntent) =>
  graph.nodes.find((node) => {
    if (node.type !== intent.type) return false;
    if (desiredPackageKey(node.identity) === intent.target) return true;
    if (node.type !== "mcp-server" || node.source === undefined) return false;
    const parsed = parseSourceQualifiedRegistrySourcePatternParts(node.source);
    return (
      parsed?.name !== undefined &&
      `${parsed.owner}/${parsed.type}/${parsed.name}` === intent.target
    );
  });

/**
 * The version a held release would preserve: the accepted one, when it is
 * still usable, still the same package, and still inside the requested range.
 * A Pack preserves only when its whole member closure is usable too.
 */
const preservableRegistryVersion = Effect.fnUntraced(function* (intent: RootUpdateIntent) {
  const desiredState = yield* DesiredStateReader;
  const graph = yield* desiredState.graph();
  // Preserving the current graph means keeping a graph that is whole.
  if (!desiredStateSettled(graph)) return Option.none<string>();

  const desired = desiredNodeForIntent(graph, intent);
  if (desired === undefined) return Option.none<string>();

  const canonical = yield* usableAcceptedCanonical({
    type: intent.type,
    name: desired.name,
  });
  if (Option.isNone(canonical)) return Option.none<string>();
  const ref = canonical.value.ref;
  if (ref.refType !== "registry" || ref.owner !== intent.owner || ref.name !== intent.name) {
    return Option.none<string>();
  }
  if (!versionSatisfiesRequest(ref.version, normalizeVersionRequest(intent.versionRange))) {
    return Option.none<string>();
  }

  if (intent.type === "pack") {
    // The desired Pack node itself was just judged usable above; every other
    // node of the closure, including another Pack sharing its name, is observed.
    const graphNodes = graph.nodes.filter(
      (node) =>
        node !== desired &&
        ((node.type === "pack" && node.name === intent.name) ||
          node.origins.some(
            (origin) => origin.type === "pack" && origin.pack.fqn === intent.target,
          )),
    );
    const usable = yield* Effect.forEach(graphNodes, (node) =>
      usableAcceptedCanonical({ type: node.type, name: node.name }).pipe(Effect.map(Option.isSome)),
    );
    if (usable.some((value) => !value)) return Option.none<string>();
  }

  return Option.some(ref.version);
});

/** The accepted version a resolution must not fall below, when there is one. */
const acceptedRegistryFloor = Effect.fnUntraced(function* (intent: RootUpdateIntent) {
  const desiredState = yield* DesiredStateReader;
  const graph = yield* desiredState.graph();
  const desired = desiredNodeForIntent(graph, intent);
  if (desired === undefined) {
    return Option.none<{ readonly version: string; readonly publisherBindingId: string }>();
  }
  const accepted = yield* acceptedResolutionRef({
    type: intent.type,
    name: desired.name,
  });
  return Option.flatMap(accepted, (ref) =>
    ref.refType === "registry" && ref.owner === intent.owner && ref.name === intent.name
      ? Option.some({ version: ref.version, publisherBindingId: ref.publisherBindingId })
      : Option.none<{ readonly version: string; readonly publisherBindingId: string }>(),
  );
});

// -----------------------------------------------------------------------------
// Per-type planning from one resolved ref
// -----------------------------------------------------------------------------

/**
 * Plan the advance for one resolved Registry ref through the same per-type
 * planner the install routes use: advancing an accepted resolution is
 * installing the version its source now offers.
 */
const planResolvedTarget = Effect.fnUntraced(function* (args: {
  readonly intent: RootUpdateIntent;
  readonly reinstall: boolean;
  readonly ref: ExtensionRef;
  readonly versionRange: Option.Option<VersionRange>;
  readonly nonInteractive: boolean;
  readonly releaseAgeEvaluation: ReleaseAgeEvaluation;
}) {
  const { intent, ref, versionRange } = args;
  const mismatch = (): Effect.Effect<never, OperationRefused> =>
    Effect.fail(
      installRefused({
        category: "internal",
        detail: `Registry resolved ${intent.target} as ${ref.type}, expected ${intent.type}`,
      }),
    );

  switch (intent.type) {
    case "skill":
      return ref.type !== "skill"
        ? yield* mismatch()
        : yield* planSkillInstall({
            skillsToInstall: [{ ref, versionRange }],
            force: args.reinstall,
          });
    case "subagent":
      return ref.type !== "subagent"
        ? yield* mismatch()
        : yield* planSubagentInstall({
            subagentsToInstall: [{ ref, versionRange }],
            force: args.reinstall,
          });
    case "rule":
      return ref.type !== "rule"
        ? yield* mismatch()
        : yield* planRuleInstall({ refs: [{ ref, versionRange }] });
    case "hook":
      return ref.type !== "hook"
        ? yield* mismatch()
        : yield* planHookInstall({ refs: [{ ref, versionRange }] });
    case "knowledge":
      return ref.type !== "knowledge"
        ? yield* mismatch()
        : yield* planKnowledgeInstall({ refs: [{ ref, versionRange }] });
    case "mcp-server": {
      if (ref.type !== "mcp-server") return yield* mismatch();
      const desiredState = yield* DesiredStateReader;
      const graph = yield* desiredState.graph();
      const desired = desiredNodeForIntent(graph, intent);
      const localName = decodeExtensionNameSync(desired?.name ?? ref.server.name);
      const conversion = yield* StepFailureConversion;
      const sourceKey = yield* settleMcpSourceIdentityFor(graph, ref, localName).pipe(
        Effect.mapError((cause) =>
          installRefused({
            category: "conflict",
            detail: conversion.toStepFailure(cause).detail,
            cause,
          }),
        ),
      );
      return yield* planMcpServerInstall({
        ref,
        localName,
        sourceKey,
        versionRange: Option.map(versionRange, (range) => range),
        force: args.reinstall,
        nonInteractive: args.nonInteractive,
      });
    }
    case "pack":
      return ref.type !== "pack"
        ? yield* mismatch()
        : yield* planPackInstall({
            packToInstall: ref,
            forceCanonical: args.reinstall,
            ...(args.reinstall
              ? { dependencyResolver: acceptedPackDependencyResolver(args.releaseAgeEvaluation) }
              : {}),
            versionRange,
            nonInteractive: args.nonInteractive,
            releaseAgeEvaluation: args.releaseAgeEvaluation,
            heldRelease: TARGETED_UPDATE_HELD_RELEASE_POLICY,
          });
  }
});

// -----------------------------------------------------------------------------
// Targeted preparation
// -----------------------------------------------------------------------------

const blockedCandidate = (context: TargetedUpdatePublicContext): BlockedUpdateCandidate => ({
  outcome: "blocked",
  name: `Update ${context.target.fqn}`,
  detail: blockerDetail(context),
  subject: context.target.fqn,
  subjectType: context.target.type,
  blockingClass: blockerClass(context.blocker),
  ...(context.blocker === undefined ? {} : { reference: context.blocker }),
  targetedContext: context,
});

/**
 * A Pack is classified as a closure rather than a member, so the
 * member-oriented blockers never see it. Desired state still gates it:
 * updating a Pack the workspace never asked for would acquire the Pack and
 * its whole member closure.
 */
const blockedUndesiredPack = (intent: RootUpdateIntent): BlockedUpdateCandidate => ({
  outcome: "blocked",
  name: `Update ${intent.target}`,
  detail: `${intent.target} is not desired by this workspace`,
  subject: intent.target,
  subjectType: intent.type,
  blockingClass: "precondition-unmet",
  reference: "not-desired",
});

/** The outcome a held release settles into: preserve, or block with evidence. */
const heldCandidate = Effect.fnUntraced(function* (args: {
  readonly intent: RootUpdateIntent;
  readonly evidence: ReleaseAgeEvidence;
  readonly evaluatedAt: string;
  readonly context?: TargetedUpdatePublicContext;
}) {
  const currentVersion = yield* preservableRegistryVersion(args.intent);
  const record = releaseAgeRecord(
    releaseAgeSubject(args.intent, Option.getOrUndefined(currentVersion)),
    args.evidence,
    Option.getOrUndefined(currentVersion),
  );
  const releaseAge: ReleaseAgeOperationEvidence = {
    evaluatedAt: args.evaluatedAt,
    holdbacks: [record],
    bypasses: [],
  };
  if (Option.isSome(currentVersion)) {
    return {
      outcome: "preserved",
      name: `Update ${args.intent.target}`,
      description: `Preserve ${args.intent.target} until its selected release is eligible`,
      subjectType: args.intent.type,
      releaseAge,
      ...(args.context === undefined ? {} : { targetedContext: args.context }),
    } satisfies PreservedUpdateCandidate;
  }
  return {
    outcome: "blocked",
    name: `Update ${args.intent.target}`,
    detail: `${args.intent.target}'s selected release is held by the minimum release age until ${args.evidence.eligibleAt}`,
    subject: args.intent.target,
    subjectType: args.intent.type,
    blockingClass: "policy-excluded",
    reference: "release-age-held",
    releaseAge,
    ...(args.context === undefined ? {} : { targetedContext: args.context }),
  } satisfies BlockedUpdateCandidate;
});

/** Settle a request that names one extension by its Registry identity. */
const prepareTargeted = Effect.fnUntraced(function* (request: TargetedUpdateRequest) {
  const intent = yield* resolveRootUpdateIntent(request.source);

  let targetedContext: TargetedUpdateContext | undefined;
  if (intent.type === "pack") {
    const desiredState = yield* DesiredStateReader;
    const graph = yield* desiredState.graph();
    if (desiredNodeForIntent(graph, intent) === undefined) {
      return blockedUndesiredPack(intent);
    }
  } else {
    targetedContext = yield* resolveTargetedUpdateContext({
      target: { type: intent.type, name: intent.name, fqn: intent.target },
      ...(Option.isNone(intent.versionRange) ? {} : { explicitRange: intent.versionRange.value }),
    });
    if (targetedContext.public.blocker !== undefined) {
      return blockedCandidate(targetedContext.public);
    }
  }

  const releaseAgeEvaluation = yield* makeConfiguredReleaseAgeEvaluation();
  const evaluatedAtText = DateTime.formatIso(releaseAgeEvaluation.evaluatedAt);
  const source = yield* resolveSource(intent.source);
  if (source.type !== "registry") {
    return yield* installRefused({
      category: "usage",
      detail: "Root update requires a Registry FQN",
    });
  }
  const providers = yield* SourceHostProviders;
  const accepted = yield* acceptedRegistryFloor(intent);
  const desired = desiredNodeForIntent(yield* (yield* DesiredStateReader).graph(), intent);
  const durableRange = Option.orElse(intent.versionRange, () =>
    Option.fromUndefinedOr(
      desired?.origins.find((origin) => origin.type === "settings")?.constraint,
    ).pipe(Option.map(decodeVersionRangeSync)),
  );
  const current = request.reinstall
    ? Option.map(
        yield* acceptedConfiguredResolution({
          type: intent.type,
          name: desired?.name ?? intent.name,
          ...(desired === undefined ? {} : { desired }),
          forceCanonical: true,
        }),
        ({ ref }) => ref,
      )
    : Option.none<ExtensionRef>();
  if (
    Option.isSome(current) &&
    current.value.refType === "registry" &&
    !versionSatisfiesRequest(current.value.version, normalizeVersionRequest(intent.versionRange))
  ) {
    return yield* installRefused({
      category: "conflict",
      detail: "The accepted version does not satisfy the requested reinstall constraint",
      suggestions: [{ description: "Omit --reinstall to select a new version" }],
    });
  }
  // Reinstall pins selection, not authorization: current exact-version metadata
  // still governs publisher approval and release-age eligibility.
  const selected = yield* providers.resolveNamedRegistry(source, {
    name: intent.name,
    type: intent.type,
    owner: intent.owner,
    versionRange:
      Option.isSome(current) && current.value.refType === "registry"
        ? Option.some(decodeVersionRangeSync(current.value.version))
        : targetedContext?.public.effectiveConstraint === undefined
          ? durableRange
          : Option.some(decodeVersionRangeSync(targetedContext.public.effectiveConstraint)),
    releaseAgeEvaluation,
    ...(Option.isSome(accepted) ? { accepted: accepted.value } : {}),
  });

  if (selected.kind === "not_found") {
    return yield* installRefused({
      category: "not_found",
      detail: `Registry extension "${selected.target}" was not found`,
    });
  }
  if (selected.kind === "version_unsatisfied") {
    return yield* installRefused({
      category: "conflict",
      title: "No compatible version",
      detail: `No visible version of "${selected.target}" satisfies ${selected.requestedRange}`,
    });
  }
  if (selected.kind === "policy_held") {
    return yield* heldCandidate({
      intent,
      evidence: selected.candidate,
      evaluatedAt: evaluatedAtText,
      ...(targetedContext === undefined ? {} : { context: targetedContext.public }),
    });
  }

  if (Option.isSome(current) && current.value.refType === "registry") {
    yield* requireAcceptedRegistryContent(current.value, selected.ref);
  }

  // A Pack-owned member advances inside its Pack's graph, so its step is the
  // member transition rather than a direct install: nothing writes a direct
  // declaration the workspace did not ask for.
  const plan: Plan<UpdateRequirements> =
    targetedContext?.public.authority === "pack-aware"
      ? yield* wrapTargetedUpdatePlan({
          plan: yield* prepareAcquisitionPlan(
            {
              _tag: "Plan",
              name: `Update ${intent.target}`,
              description: Option.some(`Update pack-derived member ${intent.target}`),
              jobs: [
                {
                  concurrency: 1,
                  steps: [
                    yield* buildPackMemberStep({
                      ref: yield* requirePackMemberRef(intent, selected.ref),
                      nonInteractive: request.nonInteractive,
                      strictAgentSync: true,
                      force: request.reinstall === true,
                      toStepFailure: (yield* StepFailureConversion).toStepFailure,
                    }),
                  ],
                },
              ],
            } satisfies Plan<UpdateRequirements>,
            request.reinstall === true,
          ),
          context: targetedContext,
        })
      : yield* planTargetedDirect({
          intent,
          durableRange,
          reinstall: request.reinstall === true,
          ref: selected.ref,
          nonInteractive: request.nonInteractive,
          releaseAgeEvaluation,
          ...(targetedContext === undefined ? {} : { context: targetedContext }),
        });

  const { holdbacks, bypasses } = releaseAgeRecords(
    releaseAgeSubject(
      intent,
      Option.isSome(accepted) &&
        accepted.value.version === selected.ref.version &&
        accepted.value.publisherBindingId === selected.ref.publisherBindingId
        ? accepted.value.version
        : undefined,
    ),
    selected,
    selected.ref.version,
  );

  return {
    outcome: "planned",
    subjectType: intent.type,
    execution: yield* prepareExecutionCandidate(plan),
    skillCandidates: request.reinstall === true ? yield* collectSkillAcquisitions(plan, false) : [],
    releaseAge: { evaluatedAt: evaluatedAtText, holdbacks, bypasses },
    ...(targetedContext === undefined
      ? {}
      : { targetedContext: targetedContext.public, fingerprintedContext: targetedContext }),
  } satisfies PlannedUpdateCandidate;
});

/** A Pack member step accepts every installable ref except a nested Pack. */
const requirePackMemberRef = (
  intent: RootUpdateIntent,
  ref: ExtensionRef,
): Effect.Effect<PackMemberRef, OperationRefused> =>
  ref.type === "pack"
    ? Effect.fail(
        installRefused({
          category: "internal",
          detail: `Registry resolved ${intent.target} as an unexpected pack`,
        }),
      )
    : ref.type !== intent.type
      ? Effect.fail(
          installRefused({
            category: "internal",
            detail: `Registry resolved ${intent.target} as ${ref.type}, expected ${intent.type}`,
          }),
        )
      : Effect.succeed(ref);

/**
 * Plan a direct advance. The durable range a direct declaration keeps is the
 * one the request named, or the one the declaration already recorded — a
 * targeted update never widens the intent the workspace expressed.
 */
const planTargetedDirect = Effect.fnUntraced(function* (args: {
  readonly intent: RootUpdateIntent;
  readonly durableRange: Option.Option<VersionRange>;
  readonly reinstall: boolean;
  readonly ref: ExtensionRef;
  readonly nonInteractive: boolean;
  readonly releaseAgeEvaluation: ReleaseAgeEvaluation;
  readonly context?: TargetedUpdateContext;
}) {
  const { intent, context } = args;

  const planned = yield* planResolvedTarget({
    intent,
    reinstall: args.reinstall,
    ref: args.ref,
    versionRange: args.durableRange,
    nonInteractive: args.nonInteractive,
    releaseAgeEvaluation: args.releaseAgeEvaluation,
  });

  const settled = yield* prepareAcquisitionPlan(planned, args.reinstall);
  if (context === undefined) {
    return {
      ...settled,
      presentation: updatePresentation(intent.type),
    } satisfies Plan<UpdateRequirements>;
  }
  return yield* wrapTargetedUpdatePlan({
    plan: settled,
    context,
    ...(Option.isNone(intent.versionRange) ? {} : { explicitRange: intent.versionRange.value }),
  });
});

// -----------------------------------------------------------------------------
// Configured preparation
// -----------------------------------------------------------------------------

/**
 * Which configured-agent outcomes the candidate projects: every selected name
 * whose unit can actually converge. A unit that is not applicable, or that
 * failed to plan, is excluded — projecting an outcome for it would promise an
 * agent state nothing is going to establish.
 */
const configuredAgentOperations = (
  plan: Plan<UpdateRequirements>,
  type: Option.Option<WorkspaceUpdatableType>,
  names: ReadonlyArray<string> | undefined,
): ReadonlyArray<ConfiguredAgentOperation> =>
  Option.match(type, {
    onNone: () => [],
    onSome: (extensionType) => {
      const nonConverging = new Set(
        plan.jobs.flatMap((job) =>
          job.steps.flatMap((step) =>
            step.key?.startsWith("not-applicable:") === true ||
            step.key?.endsWith(":planning-error") === true
              ? [nameFromLabel(step.label)]
              : [],
          ),
        ),
      );
      return [
        ...new Set(
          names ?? plan.jobs.flatMap((job) => job.steps.map((step) => nameFromLabel(step.label))),
        ),
      ]
        .filter((name) => !nonConverging.has(name))
        .map((name) => ({ extensionType, name, plannedState: "enabled" as const }));
    },
  });

/**
 * The candidate materials the repeated settlement observation reads, so the
 * candidate check and that observation share one fresh read of them.
 */
const settledMaterialPaths = Effect.fnUntraced(function* (
  materialPaths: ReadonlyArray<string>,
  entries: ReadonlyArray<SettledInstall>,
) {
  const location = yield* WorkspaceLocation;
  const path = yield* Path.Path;
  const read = new Set(
    [
      location.settingsPath,
      location.lockPath,
      ...entries.flatMap((entry) => [
        entry.canonicalPath,
        ...entry.observation.nativeLocations.flatMap((unit) => [
          unit.address.path,
          ...unit.aliases,
        ]),
      ]),
    ].map((candidate) => path.resolve(location.baseDir, candidate)),
  );
  return materialPaths.filter((candidate) => read.has(candidate));
});

/**
 * Settle a request that sweeps the configured entries. `settled` is what an
 * observation made before the sweep found settled in place.
 */
const prepareConfigured = Effect.fnUntraced(function* (
  request: ConfiguredUpdateRequest,
  settled: SettledInstalls,
) {
  const nothingToAdvance = (message: string) =>
    ({
      outcome: "nothing-configured",
      message,
      subjectType: Option.getOrElse(request.type, (): UpdateSubjectType => "mixed"),
      planDescription: request.planDescription,
    }) satisfies NothingConfiguredUpdateCandidate;

  const selection =
    request.selector === undefined
      ? ({ _tag: "All" } as const)
      : yield* resolveConfiguredUpdateSelection(request.selector);
  if (selection._tag === "NoMatch") return nothingToAdvance(selection.message);
  const names = selection._tag === "Names" ? selection.names : undefined;
  const result = yield* buildWorkspaceUpdatePlan({
    type: request.type,
    planName: request.planName,
    planDescription: request.planDescription,
    nonInteractive: request.nonInteractive,
    reinstall: request.reinstall === true,
    settled,
    ...(names === undefined ? {} : { names }),
  });

  if (result._tag === "NoConfiguredExtensions") {
    return nothingToAdvance(result.message);
  }

  // Every Registry acceptance the sweep proposed is classified against the
  // accepted resolution, so a replaced publisher binding carries the same
  // interactive-only condition here as on the install routes.
  const plan = yield* prepareAcquisitionPlan(
    result.plan,
    request.reinstall === true,
    result.instructionReadiness,
  );
  const execution = yield* prepareExecutionCandidate(plan, {
    configuredAgentOperations: configuredAgentOperations(plan, request.type, names),
  });
  return {
    outcome: "planned",
    subjectType: Option.getOrElse(request.type, (): UpdateSubjectType => "mixed"),
    execution,
    skillCandidates: request.reinstall === true ? yield* collectSkillAcquisitions(plan, false) : [],
    ...(names === undefined ? {} : { selectedNames: names }),
    ...(result.settled.length === 0
      ? {}
      : {
          settled: {
            entries: result.settled,
            materialPaths: yield* settledMaterialPaths(execution.materialPaths, result.settled),
          },
        }),
  } satisfies PlannedUpdateCandidate;
});

// -----------------------------------------------------------------------------
// prepare
// -----------------------------------------------------------------------------

/**
 * Settle an update: read the request, decide what may advance, and freeze
 * either the execution candidate or the reason there is nothing to execute.
 *
 * A sweep first observes which entries are settled in place, in its own
 * observation phase beside the document phase it plans in, so that the
 * observation shares physical reads; reacquiring accepted content observes
 * nothing.
 */
const prepareUpdate: (
  request: UpdateRequest,
) => Effect.Effect<UpdateCandidate, UpdateFailure, PrepareUpdateRequirements> = Effect.fn(
  "UpdateExtensions.prepare",
)(function* (request) {
  if (request.kind === "targeted") return yield* withWorkspaceReadView(prepareTargeted(request));
  // A Pack's members are of other types, so a sweep of Packs observes them all.
  const settled: SettledInstalls =
    request.reinstall === true
      ? new Map()
      : yield* observeSettledInstalls({
          type: Option.filter(request.type, (type) => type !== "pack"),
        });
  return yield* withWorkspaceReadView(prepareConfigured(request, settled));
});

// -----------------------------------------------------------------------------
// previewOrApply
// -----------------------------------------------------------------------------

/** A settled refusal or preservation, said as one operation outcome. */
const settledResolution = (
  candidate: BlockedUpdateCandidate | PreservedUpdateCandidate,
  execution: PlanExecution,
): OperationResolution => {
  const mode = execution.request.mode;
  switch (candidate.outcome) {
    case "blocked":
      return makeOperationResolution({
        name: candidate.name,
        description: Option.some(candidate.detail),
        mode,
        atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
        units: [],
        presentation: updatePresentation(candidate.subjectType),
        ...(candidate.releaseAge === undefined ? {} : { releaseAge: candidate.releaseAge }),
        blocking: {
          class: candidate.blockingClass,
          subject: candidate.subject,
          phase: "planning",
          detail: candidate.detail,
          causeCode: "conflict",
          ...(candidate.reference === undefined ? {} : { reference: candidate.reference }),
        },
      });
    case "preserved":
      return makeOperationResolution({
        name: candidate.name,
        description: Option.some(candidate.description),
        mode,
        atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
        units: [],
        presentation: updatePresentation(candidate.subjectType),
        releaseAge: candidate.releaseAge,
      });
  }
};

/**
 * Preview or apply a settled update, resolving to one operation outcome.
 *
 * A sweep that found nothing configured has no operation to resolve: the
 * application reports it as the no-op it is, so this takes only the
 * candidates that do describe an operation.
 */
interface UpdateResult {
  readonly resolution: OperationResolution;
  readonly installedSkills: ReadonlyArray<InstalledSkill>;
}

const previewOrApplyUpdate = (
  candidate: Exclude<UpdateCandidate, NothingConfiguredUpdateCandidate>,
  execution: PlanExecution,
) =>
  Effect.gen(function* () {
    // Entries reported already current are observed again under the
    // workspace lock; any that is no longer settled refuses the candidate as
    // stale before anything is written.
    const settled = candidate.outcome === "planned" ? candidate.settled : undefined;
    const resolution = yield* candidate.outcome === "planned"
      ? resolveExecutionCandidate(
          candidate.execution,
          execution,
          settled === undefined
            ? undefined
            : {
                additionalFreshness: () => settledInstallsStillCurrent(settled.entries),
                additionalFreshnessMaterialPaths: settled.materialPaths,
              },
        ).pipe(
          Effect.map((resolution) =>
            candidate.releaseAge === undefined
              ? resolution
              : {
                  ...resolution,
                  releaseAge: {
                    evaluatedAt: candidate.releaseAge.evaluatedAt,
                    holdbacks: normalizeReleaseAgeRecords([
                      ...candidate.releaseAge.holdbacks,
                      ...(resolution.releaseAge?.holdbacks ?? []),
                    ]),
                    bypasses: normalizeReleaseAgeRecords([
                      ...candidate.releaseAge.bypasses,
                      ...(resolution.releaseAge?.bypasses ?? []),
                    ]),
                  },
                },
          ),
        )
      : Effect.succeed(settledResolution(candidate, execution));
    const installedSkills =
      candidate.outcome === "planned"
        ? yield* settledSkillAcquisitions(candidate.skillCandidates, resolution, "reinstall")
        : [];
    return { resolution, installedSkills } satisfies UpdateResult;
  });

/**
 * The ownership context an outcome reports: a stale-candidate outcome says
 * nothing moved, whatever the classification said before the transition.
 */
export const contextForResolution = (
  context: TargetedUpdatePublicContext,
  resolution: OperationResolution,
): TargetedUpdatePublicContext =>
  resolution.blocking?.class === "stale-candidate" ? staleOutputContext(context) : context;

/** The update use case: settle a request, then preview or apply it. */
export const UpdateExtensions = {
  prepare: prepareUpdate,
  previewOrApply: previewOrApplyUpdate,
} as const;
