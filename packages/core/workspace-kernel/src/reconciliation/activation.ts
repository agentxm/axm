import {
  prepareMcpServerRemovals,
  withNativeConfigObservationView,
  type HookNativeDeclaration,
} from "../agent-adapters/index.js";
import { combineNativeLocationOutcomes, type NativeLocationOutcome } from "../locations/index.js";
/**
 * Realizing an activation change, for every extension type through one
 * recipe: publish the proposed desired state, then ask each kind manager to
 * materialize what became active or withdraw what became inactive, render the
 * shared aggregate units once for the whole change, and retire the acquired
 * content nothing reaches any more.
 *
 * What became active is materialized by the same sync steps `axm sync` runs,
 * so enabling and reconciling cannot disagree about what an active extension
 * looks like. Enabling requires a compatible configured target; accepted-state
 * sync can reconcile unsupported coverage. What became inactive is
 * withdrawn by the manager that owns the projection, which keeps canonical
 * content and the accepted resolution in place.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  SettingsReader,
  WorkspaceLocation,
  type WorkspaceOperations,
  settingsEntries,
  type AcceptedCanonicalObservation,
  type AcceptedResolutionWriter,
  type DesiredExtensionNode,
  type LockfileReader,
} from "../workspace-state/index.js";
import {
  HookManager,
  KnowledgeManager,
  McpServerManager,
  RuleManager,
  SkillManager,
  SubagentManager,
  type ExtensionManagerFailure,
  type ManagerRequirements,
} from "../materialization/index.js";
import {
  captureAgentOutputAuthority,
  observeObservedPlans,
  observeInstructionSurfacePlans,
  observeObservedInstructionSurfacePlans,
  applyObservedInstructionSurfacePlans,
} from "../projection/index.js";
import type { JobStepArtifact, PlannedJobStep, OperationRefused } from "../operations/index.js";
import { syncRefused } from "./errors.js";
import type { StepFailureConversionService } from "./step-failure-conversion.js";
import {
  collectMaterializeSteps,
  type CollectedMaterializeSteps,
  type SyncSelection,
} from "./materialize.js";
import type { SyncStepRequirements } from "./plan.js";
import { publishDesiredState, type DesiredStateProposal } from "./proposed-state.js";
import { collectUnreachableRetirementVerifying, type RetiredTreeDigest } from "./retirement.js";
import { projectionExposureRefs } from "./projection-exposure.js";
import { withAggregateObservedPlans } from "./aggregate-projection-step.js";

/** The types whose projection is a shared aggregate unit rendered once per change. */
const AGGREGATE_UNIT_TYPES: ReadonlySet<ExtensionType> = new Set<ExtensionType>([
  "rule",
  "hook",
  "knowledge",
]);

/**
 * The materialize steps an activation applies. Activation reads each type's
 * inventory for presence only, so the collection carries no inventory a
 * freshness check could compare.
 */
type ActivationMaterialization = Omit<CollectedMaterializeSteps, "inventoryObservations">;

/** An activation change, settled: what the graph will say, and how it is realized. */
export interface ActivationRealization {
  readonly proposal: DesiredStateProposal;
  readonly enabled: boolean;
  /** The desired nodes whose activation this change moves, in the resulting graph. */
  readonly subjects: ReadonlyArray<DesiredExtensionNode>;
  readonly hookWithdrawals: ReadonlyArray<HookNativeDeclaration>;
  readonly nativeWithdrawals: ReadonlyArray<NativeLocationOutcome>;
  readonly projectionExposureRefs: ReadonlyArray<ExtensionRef>;
  readonly projectionNativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly projectionFailure?: OperationRefused;
  /** The sync steps that materialize what became active. */
  readonly materialization: Option.Option<ActivationMaterialization>;
  /** The retirement of acquired content nothing reaches once the change applies. */
  readonly retirement: Option.Option<PlannedJobStep<SyncStepRequirements | LockfileReader>>;
}

/**
 * What preparing a realization verified in its caller's read phase, for that
 * caller alone: the caller takes it off before it keeps the realization, and
 * it never enters a step.
 */
export interface RealizationVerification {
  /** The tree digests the retirement of unreachable content verified. */
  readonly retiredTree?: RetiredTreeDigest;
}

/**
 * Decide how an activation change is realized, without writing anything.
 *
 * Enabling collects the materialize steps for the subjects against the
 * proposed graph. Disabling a Pack withdraws its dependency route, so the
 * members nothing else reaches are retired; disabling a leaf keeps its
 * canonical content and accepted resolution, so nothing is retired.
 */
interface ActivationRealizationInput {
  readonly proposal: DesiredStateProposal;
  readonly subjects: ReadonlyArray<DesiredExtensionNode>;
  readonly adapter: StepFailureConversionService;
}

/** A shared rewrite exposes every contributor; a proven subtraction preserves offline removal. */
export const prepareSharedProjectionExposure = Effect.fn("prepareSharedProjectionExposure")(
  function* (
    args: Pick<ActivationRealizationInput, "proposal" | "subjects">,
    removing: boolean,
    hookWithdrawals: ReadonlyArray<HookNativeDeclaration> = [],
    materialization?: ActivationMaterialization,
  ) {
    if (materialization?.steps.some((step) => step.readiness === "error"))
      return { projectionExposureRefs: [], projectionNativeLocations: [] };
    const types = new Set(args.subjects.map((node) => node.type));
    const managers = [
      ...(types.has("hook")
        ? [
            {
              manager: yield* HookManager,
              prepared: materialization?.preparedHookProjection?.plans,
            },
          ]
        : []),
      ...(types.has("rule")
        ? [{ manager: yield* RuleManager, prepared: materialization?.preparedRulePlans }]
        : []),
      ...(types.has("knowledge")
        ? [{ manager: yield* KnowledgeManager, prepared: materialization?.preparedKnowledgePlans }]
        : []),
    ];
    // Both passes observe through one syntax view: a before-pass document whose
    // text the after pass already parsed receives a copy of that parse.
    const { after, before } = yield* withNativeConfigObservationView(
      Effect.gen(function* () {
        const after = yield* Effect.forEach(managers, ({ manager, prepared }) =>
          // Retained prepared plans come from an earlier owner call and observe fresh.
          prepared === undefined
            ? manager.observedProjectionPlans(
                { desiredGraph: args.proposal.after, hookWithdrawals },
                observeObservedInstructionSurfacePlans,
              )
            : observeInstructionSurfacePlans(prepared),
        ).pipe(Effect.map((values) => values.flat()));
        const before = removing
          ? yield* Effect.forEach(managers, ({ manager }) =>
              manager.observedProjectionPlans({ desiredGraph: args.proposal.before }, (observed) =>
                observeObservedInstructionSurfacePlans(observed, { view: "current" }),
              ),
            ).pipe(Effect.map((values) => values.flat()))
          : [];
        return { after, before };
      }),
    );
    const onlyRemoves =
      removing &&
      after.every((unit) => {
        const prior = before.find(
          (entry) => entry.unitId === unit.unitId && entry.path === unit.path,
        );
        return (
          prior?.current === true &&
          (prior.nativeLocations ?? []).every(
            (location) =>
              location.state === "unchanged" &&
              (location.ownership === "owned" || location.ownership === "declared"),
          ) &&
          unit.expectedContributors.every((name) => prior.expectedContributors.includes(name)) &&
          (unit.nativeLocations ?? []).every((location) => location.state !== "created")
        );
      });
    return {
      projectionExposureRefs: onlyRemoves
        ? []
        : yield* projectionExposureRefs({
            observations: after,
            graph: args.proposal.after,
            proposedRefs: materialization?.steps.flatMap((step) => step.exposureRefs ?? []) ?? [],
          }),
      projectionNativeLocations: after.flatMap((unit) => unit.nativeLocations ?? []),
    };
  },
  Effect.catch((cause) =>
    Effect.succeed({
      projectionExposureRefs: [],
      projectionNativeLocations: [],
      projectionFailure: syncRefused({
        category: "conflict",
        detail: "Cannot establish the sources exposed by the transition's shared projections",
        cause,
      }),
    }),
  ),
);

/**
 * The MCP connections whose settings entry publishing this proposal sets, as
 * `publishDesiredState` does, when nothing else it publishes removes an entry:
 * realizing the change then runs the materialize steps with each of those
 * entries as the closure's last settings writer publication.
 */
const publishedMcpEntries = (proposal: DesiredStateProposal): ReadonlyArray<string> =>
  proposal.changes.every((change) => change.kind === "activation")
    ? proposal.changes.flatMap((change) =>
        change.kind === "activation" &&
        change.type === "mcp-server" &&
        Option.isSome(settingsEntries["mcp-server"].entry(proposal.settings, change.name))
          ? [change.name]
          : [],
      )
    : [];

/** Enabling collects acquisition and materialization under the release-age policy. */
export const prepareEnabledRealization = Effect.fnUntraced(function* (
  args: ActivationRealizationInput & {
    readonly selection: SyncSelection;
    /** The subject's usable observation from settling this change, in this read phase. */
    readonly settledSubject?: AcceptedCanonicalObservation;
  },
) {
  const { inventoryObservations: _unobserved, ...materialization } = yield* collectMaterializeSteps(
    {
      desiredState: args.proposal.after,
      settings: args.proposal.settings,
      selection: args.selection,
      requireSubagentSupport: true,
      // Activation never rechecks the collection's inventories.
      inventories: "presence",
      ...(args.settledSubject === undefined ? {} : { settledSubject: args.settledSubject }),
      publishedMcpEntries: publishedMcpEntries(args.proposal),
      adapter: args.adapter,
    },
  );
  const projections = yield* prepareSharedProjectionExposure(args, false, [], materialization);
  return {
    ...projections,
    proposal: args.proposal,
    enabled: true,
    subjects: args.subjects,
    hookWithdrawals: [],
    nativeWithdrawals: [],
    materialization: Option.some(materialization),
    retirement: Option.none<PlannedJobStep<SyncStepRequirements | LockfileReader>>(),
  } satisfies ActivationRealization;
});

/** Disabling withdraws existing outputs and may retire unreachable accepted content. */
export const prepareDisabledRealization = Effect.fnUntraced(function* (
  args: ActivationRealizationInput & {
    readonly retireUnreachable: boolean;
  },
) {
  const hookNames = new Set(
    args.subjects.filter((node) => node.type === "hook").map((node) => node.name),
  );
  const hookWithdrawals =
    hookNames.size === 0
      ? []
      : (yield* captureAgentOutputAuthority()).expectedHooks.filter(({ name }) =>
          hookNames.has(name),
        );
  const nativeWithdrawals: NativeLocationOutcome[] = [];
  const location = yield* WorkspaceLocation;
  const agentIds = yield* (yield* SettingsReader).configuredAgents;
  const mcpSubjects = args.subjects.filter((node) => node.type === "mcp-server");
  if (mcpSubjects.length > 0) {
    // Every withdrawn connection shares one preparation of the same containers;
    // each still renders, rechecks and reads back its own entry live.
    const mcpRemovals = yield* prepareMcpServerRemovals(agentIds, {
      workspaceRoot: location.baseDir,
      nativeDirectoryInputs: location.nativeDirectoryInputs,
      scope: location.scope,
      disableOnly: true,
    });
    for (const node of mcpSubjects) {
      const outcomes = yield* mcpRemovals.remove(node.name, { dryRun: true });
      const failed = outcomes.filter((outcome) => outcome._tag === "failed");
      if (failed.length > 0)
        return yield* syncRefused({
          category: "conflict",
          detail: failed.map((outcome) => outcome.reason).join("; "),
        });
      nativeWithdrawals.push(
        ...outcomes.flatMap((outcome) =>
          (outcome.targets ?? []).flatMap((target) =>
            target.nativeLocation === undefined ? [] : [target.nativeLocation],
          ),
        ),
      );
    }
  }
  if (hookWithdrawals.length > 0) {
    const observed = yield* (yield* HookManager).observedProjectionPlans(
      { desiredGraph: args.proposal.after, hookWithdrawals },
      observeObservedPlans,
    );
    nativeWithdrawals.push(...observed.flatMap((unit) => unit.nativeLocations ?? []));
  }
  const { step: retirement, verifiedTree } = args.retireUnreachable
    ? yield* collectUnreachableRetirementVerifying(args.adapter, {
        resultingGraph: args.proposal.after,
        subjects: args.subjects,
      })
    : {
        step: Option.none<PlannedJobStep<SyncStepRequirements | LockfileReader>>(),
        verifiedTree: undefined,
      };
  const projections = yield* prepareSharedProjectionExposure(args, true, hookWithdrawals);
  const realization = {
    ...projections,
    proposal: args.proposal,
    enabled: false,
    subjects: args.subjects,
    hookWithdrawals,
    nativeWithdrawals: combineNativeLocationOutcomes(nativeWithdrawals),
    materialization: Option.none<ActivationMaterialization>(),
    retirement,
  } satisfies ActivationRealization;
  return verifiedTree === undefined
    ? realization
    : ({ ...realization, retiredTree: verifiedTree } satisfies ActivationRealization &
        RealizationVerification);
});

/** Withdraw one leaf's own projection through the manager that owns it. */
const withdrawProjection = Effect.fnUntraced(function* (
  node: DesiredExtensionNode,
): Effect.fn.Return<
  void,
  ExtensionManagerFailure,
  SkillManager | SubagentManager | McpServerManager | ManagerRequirements
> {
  switch (node.type) {
    case "skill":
      return yield* (yield* SkillManager)
        .materializeDeactivate({ target: { type: "skill", name: node.name } })
        .pipe(Effect.asVoid);
    case "subagent":
      return yield* (yield* SubagentManager)
        .materializeDeactivate({ target: { type: "subagent", name: node.name } })
        .pipe(Effect.asVoid);
    case "mcp-server":
      return yield* (yield* McpServerManager)
        .materializeDeactivate({ target: { type: "mcp-server", name: node.name } })
        .pipe(Effect.asVoid);
    case "rule":
    case "hook":
    case "knowledge":
    case "pack":
      // Shared aggregate units re-render once for the whole change.
      return;
  }
});

/**
 * Render the shared aggregate units the moved subject types contribute to,
 * once for the whole change rather than once per contributor.
 */
const reconcileAggregateProjections = Effect.fnUntraced(function* (
  types: ReadonlySet<ExtensionType>,
  hookWithdrawals: ReadonlyArray<HookNativeDeclaration>,
): Effect.fn.Return<
  ReadonlyArray<string>,
  ExtensionManagerFailure,
  | RuleManager
  | HookManager
  | KnowledgeManager
  | ManagerRequirements
  | AcceptedResolutionWriter
  | WorkspaceOperations
> {
  if (!types.has("rule") && !types.has("hook") && !types.has("knowledge")) return [];
  // Each owner's eager observation is handed to the aggregate render, which
  // takes it before its first write.
  return yield* withAggregateObservedPlans(
    [
      ...(types.has("rule") ? [{ manager: yield* RuleManager }] : []),
      ...(types.has("hook") ? [{ manager: yield* HookManager, options: { hookWithdrawals } }] : []),
      ...(types.has("knowledge") ? [{ manager: yield* KnowledgeManager }] : []),
    ],
    applyObservedInstructionSurfacePlans,
  );
});

const runStep = <R>(step: PlannedJobStep<R>) =>
  step.readiness === "error"
    ? syncRefused({ category: "conflict", detail: step.errorMessage })
    : step.run;

/** What realizing a change reported: projection warnings and the artifacts its steps observed. */
interface ActivationRealized {
  readonly warnings: ReadonlyArray<string>;
  readonly artifacts: ReadonlyArray<JobStepArtifact>;
}

/**
 * Apply a settled activation change inside the caller's transaction and
 * report the projection warnings it raised and the artifacts its steps
 * observed.
 */
export const realizeActivation = Effect.fnUntraced(function* (realization: ActivationRealization) {
  yield* publishDesiredState(realization.proposal);
  const artifacts: Array<JobStepArtifact> = [];
  if (Option.isSome(realization.materialization)) {
    for (const step of realization.materialization.value.steps) {
      const result = yield* runStep(step);
      if (result.result === "success" && result.artifact !== undefined) {
        artifacts.push(result.artifact);
      }
    }
  }
  if (!realization.enabled) {
    yield* Effect.forEach(
      realization.subjects.filter((node) => !AGGREGATE_UNIT_TYPES.has(node.type)),
      withdrawProjection,
      { concurrency: 1, discard: true },
    );
  }
  const warnings = yield* reconcileAggregateProjections(
    new Set(realization.subjects.map((node) => node.type)),
    realization.hookWithdrawals,
  );
  if (Option.isSome(realization.retirement)) {
    const result = yield* runStep(realization.retirement.value);
    if (result.result === "success" && result.artifact !== undefined) {
      artifacts.push(result.artifact);
    }
  }
  return { warnings, artifacts } satisfies ActivationRealized;
});
