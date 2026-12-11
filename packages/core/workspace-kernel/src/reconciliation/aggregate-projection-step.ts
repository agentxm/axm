import * as Effect from "effect/Effect";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type {
  JobStepArtifact,
  JobStepResult,
  PlannedJobStep,
  StepFailure,
  ReadyJobStep,
  WarnJobStep,
} from "../operations/index.js";
import {
  HookManager,
  KnowledgeManager,
  RuleManager,
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type MaterializationObservation,
  type NativeProjectionOptions,
  type RuleManagerService,
  type HookManagerService,
} from "../materialization/index.js";
import {
  applyObservedInstructionSurfacePlans,
  ProjectionIoFailed,
  refreshNativeRegionReaders,
  observeObservedPlans,
  combineObservedProjectionPlans,
  type ObservedProjectionPlans,
} from "../projection/index.js";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import { projectionExposureRefs } from "./projection-exposure.js";
import {
  SettingsReader,
  WorkspaceLocation,
  type DesiredStateGraph,
} from "../workspace-state/index.js";
import { combineNativeLocationOutcomes } from "../locations/index.js";
import { kernelFailureToStepFailure } from "./failure-rendering.js";

type ManagerObservedPlans = ObservedProjectionPlans<ExtensionManagerFailure, ManagerRequirements>;

/** A shared aggregate unit's owner, and the options its plans are built with. */
export interface AggregateUnitOwner {
  readonly type: "rule" | "hook" | "knowledge";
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

const managers = [
  ["rule", RuleManager],
  ["hook", HookManager],
  ["knowledge", KnowledgeManager],
] as const;

/** A withdrawal can affect an owner even when it has no remaining contributors. */
export const aggregateOwners = Effect.fnUntraced(function* ({
  types,
  nativeProjections,
}: AggregateProjections) {
  const owners: AggregateUnitOwner[] = [];
  for (const [type, manager] of managers) {
    if (types.has(type))
      owners.push({ type, manager: yield* manager, options: nativeProjections?.[type] });
  }
  return owners;
});

/** A contributor has its own transaction when selected alone. In an atomic
 * group the containing transition runs its materialization and owns the output. */
export type ProjectionStep<R, O = never> = PlannedJobStep<R, O> & {
  readonly contribution?: {
    readonly owners: ReadonlyArray<AggregateUnitOwner>;
    readonly run: Effect.Effect<JobStepResult<O>, StepFailure, R>;
  };
};

/** Source-switch facts and release warnings travel with a component in either scope. */
export const mapStepResult = <R, O>(
  step: ProjectionStep<R, O> & (ReadyJobStep<R, O> | WarnJobStep<R, O>),
  map: (result: JobStepResult<O>) => JobStepResult<O>,
) => ({
  run: Effect.map(step.run, map),
  ...(step.contribution === undefined
    ? {}
    : {
        contribution: { ...step.contribution, run: Effect.map(step.contribution.run, map) },
      }),
});

export const combinedOwners = (all: ReadonlyArray<AggregateUnitOwner>) =>
  managers.flatMap(([type]) => {
    const matches = all.filter((owner) => owner.type === type);
    const first = matches[0];
    if (!first) return [];
    if (matches.length === 1) return [first];
    const names = matches.flatMap(({ options }) => [
      ...(options?.nativeInsertionEligibleNames ?? []),
    ]);
    return [
      { ...first, options: { ...first.options, nativeInsertionEligibleNames: new Set(names) } },
    ];
  });

export const renderAggregateProjections = (owners: ReadonlyArray<AggregateUnitOwner>) =>
  owners.length === 0
    ? Effect.succeed([])
    : withAggregateObservedPlans(owners, applyObservedInstructionSurfacePlans);

/** Region publication can create or withdraw instruction aliases. Observe
 * their final readers without changing the recorded mutation or rendering again. */
export const installedProjection = Effect.fnUntraced(function* (
  manager: AggregateUnitOwner["manager"],
) {
  const observation = yield* manager.aggregateProjectionObservation;
  const regions = observation.nativeLocations;
  if (
    !regions?.some(
      ({ address, state }) =>
        address.kind === "region" && ["created", "updated", "removed"].includes(state),
    )
  )
    return observation;
  const location = yield* WorkspaceLocation;
  const nativeLocations = yield* refreshNativeRegionReaders(regions, {
    workspaceRoot: location.baseDir,
    nativeDirectoryInputs: location.nativeDirectoryInputs,
    configuredAgentIds: yield* (yield* SettingsReader).configuredAgents,
  }).pipe(
    Effect.mapError(
      (cause) => new ProjectionIoFailed({ path: cause.target, step: "inspect", cause }),
    ),
  );
  return { ...observation, nativeLocations };
});

export type ProjectionRequirements = Effect.Services<ReturnType<typeof finalizeProjections>>;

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
    readonly refs: ReadonlyArray<ExtensionRef>;
    readonly exposureRefs: ReadonlyArray<ExtensionRef>;
    readonly scope: JobStepArtifact["scope"];
    readonly key: string;
    readonly label: string;
    readonly message: string;
  },
) => {
  if (args.refs.length < 2) return { member: {}, steps: [] };
  const step: PlannedJobStep<ProjectionRequirements> = {
    key: args.key,
    ...(args.type === "hook" ? {} : { requiresInstructionReadiness: true }),
    label: args.label,
    readiness: "ready",
    exposureRefs: args.exposureRefs,
    run: Effect.gen(function* () {
      yield* renderAggregateProjections([args]);
      const result = { result: "success", message: args.message } as const;
      if (args.type === "hook") return result;
      const observation = yield* installedProjection(args.manager);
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
    member: { enclosingClosure: "selection" as const },
    steps: [step],
  };
};

interface RenderedOwner {
  readonly type: AggregateUnitOwner["type"];
  readonly observation: MaterializationObservation;
}

const unit = { key: "projection:aggregate-units", label: "instruction files" };

const aggregateArtifact = (
  scope: JobStepArtifact["scope"],
  rendered: ReadonlyArray<RenderedOwner>,
) =>
  projectionArtifact(
    scope,
    rendered.flatMap(({ observation }) => observation.targets)[0]?.path,
    combineNativeLocationOutcomes(
      rendered.flatMap(({ observation }) => observation.nativeLocations ?? []),
    ),
  );

/** Typed canonical changes determine which Pack gets credit for a shared write. */
export type ProjectionResult = JobStepResult & {
  readonly changedContributors?: ReadonlySet<ExtensionType>;
};

export interface ChildOutcome {
  readonly result: ProjectionResult;
  readonly coverage: "eligible" | "ineligible";
  readonly id: string;
  readonly label: string;
  readonly subjects: NonNullable<PlannedJobStep<never>["subjects"]>;
  readonly owners: ReadonlyArray<AggregateUnitOwner>;
}

export const changedContributors = (rows: ReadonlyArray<ChildOutcome>) =>
  new Set(
    rows.flatMap(({ subjects, result }) =>
      result.result === "success" &&
      result.disposition !== "unchanged" &&
      result.artifact?.change !== "unchanged"
        ? subjects.map(({ type }) => type)
        : [],
    ),
  );

const attributeProjections = (
  rows: ReadonlyArray<ChildOutcome>,
  rendered: ReadonlyArray<RenderedOwner>,
) => {
  const contributors = rows.map(
    (row) => row.result.changedContributors ?? changedContributors([row]),
  );
  const changed = new Set(contributors.flatMap((types) => [...types]));
  // If canonical content was already present and only the physical output
  // needed repair, the first affected owner used to perform that repair.
  const first = (type: ExtensionType) =>
    rows.findIndex((row) => row.owners.some((o) => o.type === type));
  return rows.map((row, index) => {
    const { result, owners, subjects } = row;
    if (result.result !== "success" || result.artifact === undefined) return row;
    const relevant = rendered.filter(({ type }) =>
      owners.length > 0
        ? owners.some((o) => o.type === type)
        : subjects.some((s) => s.type === type),
    );
    if (relevant.length === 0) return row;
    const owned = relevant.map(({ type, observation }) => {
      if (contributors[index]?.has(type) || (!changed.has(type) && first(type) === index))
        return { type, observation };
      const nativeLocations = observation.nativeLocations?.map((location) =>
        ["created", "updated", "removed"].includes(location.state)
          ? { ...location, state: "unchanged" as const }
          : location,
      );
      return {
        type,
        observation: {
          ...observation,
          ...(nativeLocations === undefined ? {} : { nativeLocations }),
        },
      };
    });
    const artifact = aggregateArtifact(result.artifact.scope, owned);
    const changedHere = artifact.change !== "unchanged";
    const nativeLocations = combineNativeLocationOutcomes([
      ...(result.artifact.nativeLocations ?? []),
      ...(artifact.nativeLocations ?? []),
    ]);
    const { disposition, ...rest } = result;
    return {
      ...row,
      result: {
        ...rest,
        ...(changedHere || disposition === undefined ? {} : { disposition }),
        artifact: {
          ...result.artifact,
          nativeLocations,
          ...(changedHere && result.artifact.change === "unchanged"
            ? { change: "updated" as const }
            : {}),
          ...(owners.length === 0
            ? {}
            : {
                members: [
                  ...(result.artifact.members ?? []),
                  { id: unit.key, label: unit.label, changed: changedHere, artifact },
                ],
              }),
        },
      },
    };
  });
};

/** Publication is part of the owning transaction, before evidence and
 * postconditions. Only the Pack has a distinct projection member to report. */
const finalizeProjections = (
  owners: ReadonlyArray<AggregateUnitOwner>,
  children: ReadonlyArray<ChildOutcome>,
) =>
  Effect.gen(function* () {
    const warnings = yield* renderAggregateProjections(owners);
    const rendered = yield* Effect.forEach(owners, ({ type, manager }) =>
      Effect.map(installedProjection(manager), (observation) => ({ type, observation })),
    );
    const location = yield* WorkspaceLocation;
    const artifact = aggregateArtifact(location.scope, rendered);
    return {
      warnings,
      nativeLocations: artifact.nativeLocations ?? [],
      results: children.some(({ owners }) => owners.length > 0)
        ? attributeProjections(children, rendered)
        : [
            ...children,
            {
              id: unit.key,
              label: unit.label,
              coverage: "ineligible" as const,
              subjects: [],
              owners: [],
              result: { result: "success" as const, message: unit.label, artifact },
            },
          ],
    };
  }).pipe(Effect.mapError(kernelFailureToStepFailure));

export interface ClosureProjections<R> {
  readonly owners: ReadonlyArray<AggregateUnitOwner>;
  readonly finalize: (
    children: ReadonlyArray<ChildOutcome>,
  ) => Effect.Effect<Effect.Success<ReturnType<typeof finalizeProjections>>, StepFailure, R>;
}

export const planProjections = (
  owners: ReadonlyArray<AggregateUnitOwner>,
): ClosureProjections<ProjectionRequirements> | undefined =>
  owners.length === 0
    ? undefined
    : { owners, finalize: (children) => finalizeProjections(owners, children) };

export const packProjections = (args: AggregateProjections) =>
  Effect.map(aggregateOwners(args), planProjections);
