import { workspaceSubjectNoun } from "@agentxm/extension-model/unstable/extensions";
import type { PlanSources } from "@agentxm/workspace-kernel/planning";
/**
 * Uninstalling extensions.
 *
 * One use case behind eight command spellings. `axm uninstall @owner/type/name`
 * reads the type from the FQN; `axm <type> uninstall <selector>` already knows
 * it. From there the decision is the same: which installed extensions the
 * selector names, whether each still has anything to withdraw, and what a
 * removal is allowed to delete.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import { removeMcpServerFromAgents } from "@agentxm/workspace-kernel/agent-adapters";
import {
  proposeDesiredState,
  prepareUninstallArtifact,
  prepareSharedProjectionExposure,
  validateNativeOutputPostconditions,
  captureRequiredNativeOutputs,
  captureNativeOutputRetention,
  collectCleanupStep,
  buildReconciliationClosure,
  StepFailureConversion,
  type ResolveInstallRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  CodingAgentRepository,
  WorkspaceInvariantFacts,
  captureAgentOutputAuthority,
  expectedProjectionNames,
  observeAgentOutputs,
} from "@agentxm/workspace-kernel/projection";
import {
  AcceptedResolutionWriter,
  SettingsReader,
  WorkspaceLocation,
  prepareWorkspaceRead,
  type CanonicalObservationStatus,
} from "@agentxm/workspace-kernel/workspace-state";

import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  successfulStepState,
  withStepArtifact,
  withResultArtifact,
  type AgentOutputOperation,
  type OperationResult,
  type OperationJournal,
  type ResolvePlanInteraction,
  type Plan,
  type PlanExecution,
  OperationRefused,
  installRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  prepareCompositeChildPlan,
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type CompositeChildPlanOptions,
  type ExecutionCandidate,
} from "@agentxm/workspace-kernel/planning";

import { parseHookUninstallRequest, planHookUninstall } from "@agentxm/extension-kinds/hooks";
import {
  parseKnowledgeUninstallRequest,
  planKnowledgeUninstall,
} from "@agentxm/extension-kinds/knowledge";
import {
  parseMcpServerUninstallRequest,
  planMcpServerUninstall,
} from "@agentxm/extension-kinds/mcp-connections";
import {
  finalizePackUninstallIntent,
  parsePackUninstallSelectors,
  planPackUninstall,
  type PackUninstallRequirements,
} from "@agentxm/extension-kinds/packs";
import {
  parseRuleUninstallRequest,
  planRuleUninstall,
} from "@agentxm/extension-kinds/instructions";
import { parseSkillUninstallRequest, planSkillUninstall } from "@agentxm/extension-kinds/skills";
import {
  parseSubagentUninstallRequest,
  planSubagentUninstall,
} from "@agentxm/extension-kinds/subagents";
import type { InstallExecutionFailure } from "../install/vocabulary.js";
import { resolveRootUninstallIntent } from "./root-intent.js";
import { resolveUninstallName, typedUninstallSelector } from "./undesired-target.js";

// -----------------------------------------------------------------------------
// Request
// -----------------------------------------------------------------------------

/** One uninstall request, whatever command spelling produced it. */
export interface UninstallExtensionsRequest {
  /**
   * The type the command fixed. `none` is the root form, which accepts only a
   * registry FQN because that is the one spelling that names its own type.
   */
  readonly type: Option.Option<InstallableExtensionType>;
  /** A name, a glob, or a registry FQN, as the person typed it. */
  readonly selector: string;
}

// -----------------------------------------------------------------------------
// Candidate
// -----------------------------------------------------------------------------

/**
 * A settled removal: every target is resolved and nothing is written. `type`
 * is the type the removal settled on, which the root form derived from the
 * FQN; `names` are the extensions it will withdraw. A composite operation
 * settles the removal as a child plan it seals itself, so its `execution` is
 * that plan.
 */
interface UninstallExtensionsCandidate<
  Execution = ExecutionCandidate<PrepareUninstallRequirements>,
> {
  readonly type: InstallableExtensionType;
  /** The bound local subject. A pattern selects a set and names no single subject. */
  readonly literalName: Option.Option<string>;
  readonly names: ReadonlyArray<string>;
  readonly planName: string;
  readonly execution: Execution;
}

/** Every failure settling a removal can surface before anything is written. */
type UninstallExtensionsFailure = OperationRefused | InstallExecutionFailure;

/** Everything settling a removal reads before it freezes a candidate. */
export type PrepareUninstallRequirements = PackUninstallRequirements | ResolveInstallRequirements;

interface PlannedUninstall {
  readonly names: ReadonlyArray<string>;
  readonly plan: Plan<PackUninstallRequirements>;
  /** Canonical observations the planner already made for its targets over the current graph. */
  readonly canonical?: ReadonlyArray<PlannedCanonical>;
}

/** What a removal artifact describes of one target's canonical observation. */
interface PlannedCanonical {
  readonly name: string;
  readonly canonical: Option.Option<{
    readonly path: string | undefined;
    readonly status: CanonicalObservationStatus;
    readonly sharedPackage: boolean;
  }>;
}

/** Both progress and the final report describe removal of the local connection. */
const uninstallPresentation = (type?: InstallableExtensionType) => ({
  verb:
    type === "mcp-server"
      ? {
          imperative: "remove",
          past: "Removed",
          gerund: "Removing",
          unchanged: "Nothing to remove",
        }
      : {
          imperative: "uninstall",
          past: "Uninstalled",
          gerund: "Uninstalling",
          unchanged: "Nothing to uninstall",
        },
  subject:
    type === undefined
      ? { singular: "extension", plural: "extensions" }
      : workspaceSubjectNoun(type),
});

const planForType = (
  type: InstallableExtensionType,
  selector: string,
): Effect.Effect<PlannedUninstall, UninstallExtensionsFailure, PrepareUninstallRequirements> => {
  switch (type) {
    case "skill":
      return Effect.gen(function* () {
        const intent = yield* parseSkillUninstallRequest(selector);
        return {
          names: intent.targets.map((target) => target.name),
          plan: yield* planSkillUninstall(intent),
        };
      });
    case "subagent":
      return Effect.gen(function* () {
        const intent = yield* parseSubagentUninstallRequest(selector);
        return {
          names: intent.targets.map((target) => target.name),
          plan: yield* planSubagentUninstall(intent),
        };
      });
    case "mcp-server":
      return Effect.gen(function* () {
        const intent = parseMcpServerUninstallRequest(selector);
        return {
          names: intent.targets.map((target) => target.name),
          plan: yield* planMcpServerUninstall(intent),
        };
      });
    case "rule":
      return Effect.gen(function* () {
        const intent = yield* parseRuleUninstallRequest(selector);
        return {
          names: intent.targets.map((target) => target.name),
          plan: yield* planRuleUninstall(intent),
        };
      });
    case "hook":
      return Effect.gen(function* () {
        const intent = yield* parseHookUninstallRequest(selector);
        return {
          names: intent.targets.map((target) => target.name),
          plan: yield* planHookUninstall(intent),
        };
      });
    case "knowledge":
      return Effect.gen(function* () {
        const intent = yield* parseKnowledgeUninstallRequest(selector);
        const planned = yield* planKnowledgeUninstall(intent);
        return {
          names: intent.targets.map((target) => target.name),
          plan: planned.plan,
          canonical: planned.canonical,
        };
      });
    case "pack":
      return Effect.gen(function* () {
        const selectors = yield* parsePackUninstallSelectors(selector);
        const intent = yield* finalizePackUninstallIntent(selectors);
        return {
          names: intent.packsToUninstall.map((pack) => pack.name),
          plan: yield* planPackUninstall(intent),
        };
      });
  }
};

// -----------------------------------------------------------------------------
// prepare
// -----------------------------------------------------------------------------

/** How a planned removal is settled: as its own candidate, or as a composite's child plan. */
type SealUninstallPlan<Execution> = (
  plan: Plan<PrepareUninstallRequirements>,
  options: CompositeChildPlanOptions,
) => Effect.Effect<Execution, UninstallExtensionsFailure, PrepareUninstallRequirements>;

/** Settle a removal without writing anything, settling its plan with `seal`. */
const settleUninstallExtensions: <Execution>(
  request: UninstallExtensionsRequest,
  seal: SealUninstallPlan<Execution>,
) => Effect.Effect<
  UninstallExtensionsCandidate<Execution>,
  UninstallExtensionsFailure,
  PrepareUninstallRequirements
> = Effect.fn("UninstallExtensions.prepare")(function* <Execution>(
  request: UninstallExtensionsRequest,
  seal: SealUninstallPlan<Execution>,
) {
  const conversion = yield* StepFailureConversion;
  const acceptedWriter = yield* AcceptedResolutionWriter;
  const resolved = yield* Option.match(request.type, {
    onSome: (type) =>
      Effect.fromResult(typedUninstallSelector(type, request.selector)).pipe(
        Effect.map(({ selector, subject }) => ({ type, selector, subject })),
      ),
    onNone: () =>
      Effect.fromResult(resolveRootUninstallIntent(request.selector)).pipe(
        Effect.map((intent) => ({
          type: intent.type,
          selector: intent.source,
          subject: { type: intent.type, name: intent.name, owner: intent.owner },
        })),
      ),
  });
  // An installed package no desired route reaches is sync's to reconcile, not
  // intent this removal can withdraw.
  const selector =
    resolved.type === "pack" || resolved.subject === undefined
      ? resolved.selector
      : yield* resolveUninstallName(resolved.subject);
  const presentation = uninstallPresentation(resolved.type);
  const planned = yield* planForType(resolved.type, selector);
  const proposal = yield* proposeDesiredState(
    planned.names.map((name) => ({ kind: "remove", type: resolved.type, name })),
  ).pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "conflict",
        detail: "Cannot derive desired state after uninstall",
        cause,
      }),
    ),
  );
  const projectionSubjects = proposal.before.nodes.filter(
    (node) =>
      (node.type === resolved.type && planned.names.includes(node.name)) ||
      (node.enabled &&
        !proposal.after.nodes.some(
          (next) => next.type === node.type && next.name === node.name && next.enabled,
        )),
  );
  // Removal describes the proposed graph while retaining current ownership of its native outputs.
  const outputAuthority = captureAgentOutputAuthority();
  const agentOutputs = Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const layout = yield* Ref.get(location.layout);
    // The cleanup's desired agents: no artifact reads which outputs remain desired.
    const desiredAgentIds = new Set(
      (yield* (yield* CodingAgentRepository).getMaterializationAgents()).map(({ id }) => id),
    );
    const authority = yield* outputAuthority;
    const inventory = yield* observeAgentOutputs({
      types: projectionSubjects.map((subject) => subject.type),
      nativeDirectoryInputs: location.nativeDirectoryInputs,
      workspaceRoot: location.baseDir,
      scope: location.scope,
      desiredAgentIds,
      expectedNames: expectedProjectionNames(proposal.after),
      ...authority,
      authoredSkills: { layout, entries: yield* settings.entries("skill") },
    });
    return { authority, inventory };
  });
  const managedOutputFacts = (yield* WorkspaceInvariantFacts).managedOutputFacts;
  const removedHookNames = new Set(
    projectionSubjects
      .filter(
        (node) =>
          node.type === "hook" &&
          !proposal.after.nodes.some(
            (next) => next.type === "hook" && next.name === node.name && next.enabled,
          ),
      )
      .map((node) => node.name),
  );
  const hookWithdrawals =
    removedHookNames.size === 0
      ? []
      : (yield* outputAuthority.pipe(
          Effect.mapError((cause) =>
            installRefused({
              category: "conflict",
              detail: "Cannot establish native ownership before removal",
              cause,
            }),
          ),
        )).expectedHooks.filter(({ name }) => removedHookNames.has(name));
  const projectionExposure = yield* prepareSharedProjectionExposure(
    { proposal, subjects: projectionSubjects },
    true,
    hookWithdrawals,
  );
  // The plan's own name stands whichever spelling produced it: the removal a
  // person asked for is type-specific, and the plan name is what they read.
  // Only the presented subject varies — the root form routes across every
  // type, so it presents the default subject rather than the one this
  // request happened to settle on.
  const leafType = resolved.type === "pack" ? undefined : resolved.type;
  const artifacts =
    leafType === undefined
      ? []
      : yield* Effect.forEach(planned.names, (name) => {
          const canonical = planned.canonical?.find((entry) => entry.name === name)?.canonical;
          return prepareUninstallArtifact({ type: leafType, name }, proposal, {
            ...(canonical === undefined ? {} : { canonical }),
            agentOutputs: agentOutputs.pipe(Effect.map(({ inventory }) => inventory)),
            managedOutputFacts,
          });
        }).pipe(
          Effect.mapError((cause) =>
            installRefused({
              category: "conflict",
              detail: "Cannot establish uninstall effects",
              cause,
            }),
          ),
        );
  const artifactByName = new Map(
    planned.names.flatMap((name, index) =>
      artifacts[index] === undefined ? [] : [[name, artifacts[index]] as const],
    ),
  );
  const jobs: Plan<PrepareUninstallRequirements>["jobs"] = yield* Effect.forEach(
    planned.plan.jobs,
    (job) =>
      Effect.gen(function* () {
        const steps = yield* Effect.forEach(job.steps, (step) =>
          Effect.gen(function* () {
            if (step.readiness === "error" || leafType === undefined) return step;
            const subject = step.subjects?.find(({ type }) => type === leafType);
            if (subject === undefined) return step;
            const artifact = artifactByName.get(subject.name);
            if (artifact === undefined) return step;
            if ((artifact.targets?.length ?? 0) === 0 && (artifact.references?.length ?? 0) === 0) {
              // Nothing exists to withdraw: the planner's descriptive artifact
              // would name paths that are neither present nor changed, so the
              // step declares none, and a result that changed nothing reports
              // the empty evidence instead.
              const { artifact: _descriptive, ...withoutArtifact } = step;
              return {
                ...withoutArtifact,
                proposal: artifact.change,
                run: step.run.pipe(
                  Effect.map((result) =>
                    result.result === "success" && successfulStepState(result) === "unchanged"
                      ? withResultArtifact(result, artifact)
                      : result,
                  ),
                ),
              };
            }
            // Preflight only a native entry the resulting graph will withdraw.
            // The manager repeats this check on the live file before it writes.
            if (
              leafType === "mcp-server" &&
              artifact.targets?.some((item) => item.unitId === "mcp-server:native-config-entry")
            ) {
              const location = yield* WorkspaceLocation;
              const agents = yield* (yield* SettingsReader).configuredAgents;
              const preview = yield* removeMcpServerFromAgents(agents, {
                nativeDirectoryInputs: location.nativeDirectoryInputs,
                workspaceRoot: location.baseDir,
                scope: location.scope,
                serverName: subject.name,
                dryRun: true,
              }).pipe(Effect.result);
              if (Result.isFailure(preview))
                return {
                  label: step.label,
                  subjects: [subject],
                  readiness: "error" as const,
                  errorMessage: conversion.toStepFailure(preview.failure).detail,
                };
            }
            const retainedNativeOutputs = yield* captureRequiredNativeOutputs(
              proposal.after.nodes.flatMap((node) =>
                node.enabled && node.type === leafType && node.name === subject.name
                  ? [{ type: leafType, name: node.name }]
                  : [],
              ),
            ).pipe(
              Effect.mapError((cause) =>
                installRefused({
                  category: "conflict",
                  detail: "Cannot observe retained native outputs",
                  cause,
                }),
              ),
            );
            // Native MCP and Hook withdrawal belongs to the targeted manager.
            // An absence-retention step would promise to preserve the same unit it removes.
            const cleanup =
              leafType === "mcp-server" || leafType === "hook"
                ? Option.none()
                : yield* agentOutputs.pipe(
                    Effect.flatMap(({ authority, inventory }) =>
                      collectCleanupStep({
                        expectedNames: expectedProjectionNames(proposal.after),
                        prepared: {
                          authority,
                          inventory,
                        },
                        subjects: [{ type: leafType, name: subject.name }],
                        adapter: conversion,
                      }),
                    ),
                    Effect.mapError((cause) =>
                      installRefused({
                        category: "conflict",
                        detail: "Cannot establish owned uninstall outputs",
                        cause,
                      }),
                    ),
                  );
            const removal = {
              ...withStepArtifact(step, artifact),
              run: step.run.pipe(
                Effect.map((result) =>
                  result.result === "success"
                    ? withResultArtifact(result, {
                        ...artifact,
                        ...(result.artifact?.nativeLocations === undefined
                          ? {}
                          : { nativeLocations: result.artifact.nativeLocations }),
                      })
                    : result,
                ),
              ),
            };
            return yield* buildReconciliationClosure<
              OperationRefused,
              PrepareUninstallRequirements
            >({
              label: step.label,
              message: artifact.references?.some(
                (reference) =>
                  reference.state === "retained" &&
                  reference.reason === "required by resulting desired state",
              )
                ? `${presentation.verb.past} ${step.label}; retained its package for remaining desired routes`
                : `${presentation.verb.past} ${step.label}`,
              artifact,
              children: [
                ...Option.toArray(cleanup).map((step) => ({
                  step,
                  coverage: "ineligible" as const,
                })),
                { step: removal, coverage: "eligible" },
              ],
              // The cleanup's row withdrawals and the removal's resolution
              // withdrawal commit once, so exact withdrawal restores the prior
              // lockfile bytes.
              acceptedResolutions: acceptedWriter.withBatch,
              toStepFailure: conversion.toStepFailure,
              validate: Effect.void,
              captureNativeRetention: (expected) =>
                captureNativeOutputRetention([...retainedNativeOutputs, ...expected]),
              validateNativeOutputs: (locations, expected, retained) =>
                validateNativeOutputPostconditions(
                  locations,
                  [...retainedNativeOutputs, ...expected],
                  retained,
                ),
            }).pipe(
              Effect.map((closure) => ({
                ...closure,
                ...(step.key === undefined ? {} : { key: step.key }),
              })),
            );
          }),
        );
        return { ...job, steps };
      }),
  );
  const plan: Plan<PrepareUninstallRequirements> = {
    ...planned.plan,
    jobs: jobs.map((job) => ({
      ...job,
      steps: job.steps.map((step) => {
        if (step.readiness === "error") return step;
        if ("projectionFailure" in projectionExposure)
          return {
            readiness: "error" as const,
            label: step.label,
            ...(step.subjects === undefined ? {} : { subjects: step.subjects }),
            errorMessage: conversion.toStepFailure(projectionExposure.projectionFailure).detail,
            ...(step.artifact === undefined ? {} : { artifact: step.artifact }),
          };
        const projected =
          step.artifact === undefined
            ? step
            : withStepArtifact(step, {
                ...step.artifact,
                nativeLocations: [
                  ...(step.artifact.nativeLocations ?? []),
                  ...projectionExposure.projectionNativeLocations,
                ],
              });
        return {
          ...projected,
          exposureRefs: [
            ...(step.exposureRefs ?? []),
            ...projectionExposure.projectionExposureRefs,
          ],
        };
      }),
    })),
    presentation,
  };
  // Every removal withdraws the extension's per-agent projection, so the
  // candidate carries the configured-agent operation the resolution projects
  // before the removal and verifies after it.
  const agentOutputOperations: ReadonlyArray<AgentOutputOperation> = planned.names.map((name) => {
    const retained = proposal.after.nodes.find(
      (node) => node.type === resolved.type && node.name === name,
    );
    return {
      extensionType: resolved.type,
      name,
      plannedState: retained === undefined ? "absent" : retained.enabled ? "enabled" : "disabled",
    };
  });
  const execution = yield* seal(plan, {
    agentOutputOperations,
    executionWithdrawals: projectionSubjects.filter(
      (subject) =>
        !proposal.after.nodes.some(
          (node) => node.type === subject.type && node.name === subject.name && node.enabled,
        ),
    ),
  });
  return {
    type: resolved.type,
    literalName: Option.map(Option.fromUndefinedOr(resolved.subject), (subject) =>
      subject.type === "pack" ? subject.name : selector,
    ),
    names: planned.names,
    planName: plan.name,
    execution,
  } satisfies UninstallExtensionsCandidate<Execution>;
}, prepareWorkspaceRead("observations"));

/** Settle a removal without writing anything. */
const prepareUninstallExtensions = (request: UninstallExtensionsRequest) =>
  settleUninstallExtensions(request, prepareExecutionCandidate);

/**
 * Settle a removal as one child of a composite operation, which keeps the
 * child's steps, risk conditions and configured-agent operations and seals
 * them in its own candidate.
 */
export const prepareCompositeUninstallExtensions = (request: UninstallExtensionsRequest) =>
  settleUninstallExtensions(request, prepareCompositeChildPlan);

// -----------------------------------------------------------------------------
// previewOrApply
// -----------------------------------------------------------------------------

/** Preview or apply a settled removal, resolving to one operation outcome. */
const previewOrApplyUninstallExtensions = (
  candidate: UninstallExtensionsCandidate,
  execution: PlanExecution,
): Effect.Effect<
  OperationResult,
  UninstallExtensionsFailure,
  PrepareUninstallRequirements | PlanSources | OperationJournal | ResolvePlanInteraction
> => resolveExecutionCandidate(candidate.execution, execution);

/**
 * Plan withdrawal by name, pattern or registry identity. A request without a type requires a
 * fully qualified identity. Invalid selections fail before execution.
 *
 * @example
 * ```ts
 * import { UninstallExtensions } from "@agentxm/workspace-features/lifecycle"
 * import * as Option from "effect/Option"
 * const plan = UninstallExtensions.prepare({ type: Option.some("skill"), selector: "review" })
 * ```
 */
export const UninstallExtensions = {
  presentation: uninstallPresentation,
  prepare: prepareUninstallExtensions,
  previewOrApply: previewOrApplyUninstallExtensions,
} as const;
