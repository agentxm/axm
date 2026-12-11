import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { JobStepArtifact, JobStepResult, PlannedJobStep } from "../operations/index.js";
import {
  HookManager,
  KnowledgeManager,
  RuleManager,
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type NativeProjectionOptions,
  type RuleManagerService,
  type HookManagerService,
} from "../materialization/index.js";
import {
  applyObservedInstructionSurfacePlans,
  observeObservedPlans,
  combineObservedProjectionPlans,
  type ObservedProjectionPlans,
} from "../projection/index.js";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import { projectionExposureRefs } from "./projection-exposure.js";
import { WorkspaceLocation, type DesiredStateGraph } from "../workspace-state/index.js";
import { combineNativeLocationOutcomes } from "../locations/index.js";
import { kernelFailureToStepFailure } from "./failure-rendering.js";
import type { InstallStepRequirements } from "./install-vocabulary.js";

type ManagerObservedPlans = ObservedProjectionPlans<ExtensionManagerFailure, ManagerRequirements>;

/** A shared aggregate unit's owner, and the options its plans are built with. */
interface AggregateUnitOwner {
  readonly manager: Pick<
    RuleManagerService,
    "observedProjectionPlans" | "aggregateProjectionObservation"
  >;
  readonly options?: NativeProjectionOptions | undefined;
}

/**
 * Build every owner's plans in order, each owner observing its own plans as
 * its pre-write refusal, and hand the combined observations to `use`. Every
 * owner's call stays open until `use` ends, so `use` takes the observations
 * before it writes.
 */
const withAggregateObservedPlans = <A, E, R>(
  owners: ReadonlyArray<AggregateUnitOwner>,
  use: (observed: ManagerObservedPlans) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E | ExtensionManagerFailure, R | ManagerRequirements> => {
  const from = (
    index: number,
    parts: ReadonlyArray<ManagerObservedPlans>,
  ): Effect.Effect<A, E | ExtensionManagerFailure, R | ManagerRequirements> => {
    const owner = owners[index];
    return owner === undefined
      ? use(combineObservedProjectionPlans(parts))
      : owner.manager.observedProjectionPlans(owner.options, (observed) =>
          from(index + 1, [...parts, observed]),
        );
  };
  return from(0, []);
};

/** Hook consent and writer routes belong to the same observation as exposure.
 * Settle the manager's preparation failure before the exposure failure. */
export const prepareHookProjection = (
  manager: HookManagerService,
  refs: ReadonlyArray<HookExtensionRef>,
  options: NativeProjectionOptions,
  graph: DesiredStateGraph,
  proposedRefs: ReadonlyArray<ExtensionRef>,
) =>
  manager.observedPrepareProjection(
    refs,
    options,
    ({ observed, acceptedContent, writerRoutes, preparedManifests }) =>
      observeObservedPlans(observed).pipe(
        Effect.flatMap((observations) =>
          projectionExposureRefs({ observations, graph, proposedRefs }),
        ),
        Effect.result,
        Effect.map((exposure) => ({ exposure, acceptedContent, writerRoutes, preparedManifests })),
      ),
  );

interface AggregateProjections {
  readonly types: ReadonlySet<ExtensionType>;
  readonly nativeProjections?: Readonly<
    Partial<Record<"rule" | "hook" | "knowledge", NativeProjectionOptions>>
  >;
}

/** A withdrawal can affect an owner even when it has no remaining contributors. */
export const aggregateOwners = Effect.fnUntraced(function* ({
  types,
  nativeProjections,
}: AggregateProjections) {
  const owners: AggregateUnitOwner[] = [];
  if (types.has("rule"))
    owners.push({ manager: yield* RuleManager, options: nativeProjections?.rule });
  if (types.has("hook"))
    owners.push({ manager: yield* HookManager, options: nativeProjections?.hook });
  if (types.has("knowledge"))
    owners.push({ manager: yield* KnowledgeManager, options: nativeProjections?.knowledge });
  return owners;
});

export const renderAggregateProjections = (owners: ReadonlyArray<AggregateUnitOwner>) =>
  owners.length === 0
    ? Effect.succeed([])
    : withAggregateObservedPlans(owners, applyObservedInstructionSurfacePlans);

const projectionArtifact = (
  scope: JobStepArtifact["scope"],
  path: string | undefined,
  nativeLocations: JobStepArtifact["nativeLocations"],
): JobStepArtifact => ({
  path: path ?? "instruction files",
  scope,
  change: nativeLocations?.some((location) =>
    ["created", "updated", "removed"].includes(location.state),
  )
    ? "updated"
    : "unchanged",
  ...(nativeLocations === undefined ? {} : { nativeLocations }),
});

/** A single direct install renders inside its member transaction. Multiple
 * members keep the visible trailing step. Hooks report through their members. */
export const directInstallProjection = (
  args: AggregateUnitOwner & {
    readonly type: "rule" | "knowledge" | "hook";
    readonly refs: ReadonlyArray<ExtensionRef>;
    readonly exposureRefs: ReadonlyArray<ExtensionRef>;
    readonly scope: JobStepArtifact["scope"];
    readonly key: string;
    readonly label: string;
    readonly message: string;
  },
) => {
  if (args.refs.length < 2) return { member: {}, steps: [] };
  const step: PlannedJobStep<InstallStepRequirements> = {
    key: args.key,
    ...(args.type === "hook" ? {} : { requiresInstructionReadiness: true }),
    label: args.label,
    readiness: "ready",
    exposureRefs: args.exposureRefs,
    run: Effect.gen(function* () {
      yield* renderAggregateProjections([args]);
      const result = { result: "success", message: args.message } as const;
      if (args.type === "hook") return result;
      const observation = yield* args.manager.aggregateProjectionObservation;
      return {
        ...result,
        artifact: projectionArtifact(
          args.scope,
          observation.targets[0]?.path,
          observation.nativeLocations,
        ),
      };
    }).pipe(Effect.mapError(kernelFailureToStepFailure)),
  };
  return {
    member: { enclosingClosure: { projections: [args.type], postconditions: [] } },
    steps: [step],
  };
};

/** Pack withdrawals and acquisitions run before this final step in their closure. */
export const buildAggregateProjectionStep = (args: AggregateProjections) =>
  Effect.gen(function* () {
    const owners = yield* aggregateOwners(args);
    if (owners.length === 0) return Option.none<PlannedJobStep<InstallStepRequirements>>();
    return Option.some<PlannedJobStep<InstallStepRequirements>>({
      key: "projection:aggregate-units",
      label: "instruction files",
      readiness: "ready",
      run: Effect.gen(function* () {
        const warnings = yield* renderAggregateProjections(owners);
        const location = yield* WorkspaceLocation;
        const observations = yield* Effect.forEach(
          owners,
          (owner) => owner.manager.aggregateProjectionObservation,
        );
        const targets = observations.flatMap((observation) => observation.targets);
        const nativeLocations = combineNativeLocationOutcomes(
          observations.flatMap((observation) => observation.nativeLocations ?? []),
        );
        return {
          result: "success",
          message: "Rendered shared aggregate units from the complete contributor set",
          ...(warnings.length === 0 ? {} : { warnings }),
          artifact: projectionArtifact(location.scope, targets[0]?.path, nativeLocations),
        } satisfies JobStepResult;
      }).pipe(Effect.mapError(kernelFailureToStepFailure)),
    });
  });
