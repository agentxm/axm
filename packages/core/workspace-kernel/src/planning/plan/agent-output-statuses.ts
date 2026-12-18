/**
 * Agent output statuses of an execution candidate: the per-agent
 * outcomes a prepared plan projects before apply, and the fresh readback that
 * verifies them after apply.
 */

import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  StepFailure,
  type CompletedJobStep,
  type AgentOutputOperation,
  type AgentOutputStatus,
  type ExecutedPlan,
  type Plan,
  type PlannedJobStep,
} from "../../operations/index.js";
import {
  AgentOutputStatusProvider,
  WorkspaceLocation,
  observeConfiguredTargets,
  resolveConfiguredExtensionObservations,
  verifyWorkspaceRead,
  workspaceStateReadFailureToStepFailure,
  type AgentOutputStatusProviderService,
} from "../../workspace-state/index.js";
import { deriveAgentOutputStatuses } from "../../agent-adapters/index.js";
import {
  isNativeMutation,
  nativeUnitKey,
  nativeUnitReference,
  combineNativeLocationOutcomes,
  type NativeLocationOutcome,
} from "../../locations/index.js";
import { enterPhase, withPhaseSpan } from "./operation-phase.js";

const withPlannedAgentOutputStatuses = <Requirements, Output>(
  plan: Plan<Requirements, Output>,
  outcomes: ReadonlyMap<PlannedJobStep<Requirements, Output>, ReadonlyArray<AgentOutputStatus>>,
): Plan<Requirements, Output> => ({
  ...plan,
  jobs: plan.jobs.map((job) => ({
    ...job,
    steps: job.steps.map((step): PlannedJobStep<Requirements, Output> => {
      const agentOutputStatuses = (outcomes.get(step) ?? []).map((outcome): AgentOutputStatus =>
        step.readiness === "error" && outcome.outcome === "projected"
          ? {
              ...outcome,
              outcome: "blocked",
              reasonCode: "plan-step-blocked",
              reason: step.errorMessage,
            }
          : outcome,
      );
      const reported =
        step.artifact === undefined
          ? { ...step, agentOutputStatuses }
          : { ...step, agentOutputStatuses, artifact: { ...step.artifact, agentOutputStatuses } };
      if (reported.readiness === "error") return reported;
      const obstruction = agentOutputStatuses.find(
        ({ outcome }) => outcome === "blocked" || outcome === "failed",
      );
      if (obstruction !== undefined)
        return { ...reported, readiness: "error", errorMessage: obstruction.reason };
      return reported;
    }),
  })),
});

const withExecutedAgentOutputStatuses = <Output>(
  plan: ExecutedPlan<Output>,
  outcomes: ReadonlyArray<AgentOutputStatus>,
): ExecutedPlan<Output> => ({
  ...plan,
  jobs: plan.jobs.map((job) => ({
    ...job,
    steps: job.steps.map((step) => {
      const agentOutputStatuses = outcomes.filter((current) =>
        step.agentOutputStatuses?.some(
          (planned) =>
            planned.extensionType === current.extensionType &&
            planned.name === current.name &&
            planned.agentId === current.agentId,
        ),
      );
      const result = step.result;
      if (
        result.result !== "success" ||
        result.artifact === undefined ||
        result.artifact.agentOutputStatuses?.length
      )
        return { ...step, agentOutputStatuses };
      return {
        ...step,
        agentOutputStatuses,
        result: { ...result, artifact: { ...result.artifact, agentOutputStatuses } },
      };
    }),
  })),
});

/**
 * Project the requested lifecycle state, preserving current owner evidence of
 * obstructions. Missing output is work for the prepared plan, not a failed
 * projection; only apply's fresh readback can claim verified currency.
 */
const outcomesFor = (
  scope: WorkspaceScope,
  provider: AgentOutputStatusProviderService,
  configuredAgents: ReadonlyArray<string>,
  operation: AgentOutputOperation,
  plannedLocations: ReadonlyArray<NativeLocationOutcome>,
  plannedTargets: ReadonlySet<string>,
  partial: boolean,
): Effect.Effect<ReadonlyArray<AgentOutputStatus>> => {
  const generic = deriveAgentOutputStatuses({
    type: operation.extensionType,
    name: operation.name,
    agentIds: configuredAgents,
    scope,
    state: "projected",
    targetState: operation.plannedState,
    installed: true,
  });
  if (
    configuredAgents.length === 0 ||
    operation.plannedState !== "enabled" ||
    operation.extensionType === "pack"
  )
    return Effect.succeed(generic);
  return resolveConfiguredExtensionObservations(provider, {
    type: operation.extensionType,
    state: "current",
    scope,
    agentIds: configuredAgents,
    rows: [
      {
        name: operation.name,
        targetState: operation.plannedState,
        installed: null,
      },
    ],
  }).pipe(
    Effect.map((observations) => {
      const observed = observations.get(operation.name);
      return generic.map((planned): AgentOutputStatus => {
        const current = observed?.agentOutputStatuses.find(
          ({ agentId }) => agentId === planned.agentId,
        );
        const units =
          observed?.nativeLocations.filter((unit) =>
            unit.configuredConsumers.includes(planned.agentId),
          ) ?? [];
        // A sibling's preflight describes its own addresses. A missing
        // subject can use only the units its native observer identified.
        const nativePlan = plannedLocations.filter(
          (unit) =>
            unit.configuredConsumers.includes(planned.agentId) &&
            (!partial || units.some((observed) => nativeUnitKey(observed) === nativeUnitKey(unit))),
        );
        const writtenUnitKeys = new Set(nativePlan.filter(isNativeMutation).map(nativeUnitKey));
        const writesUnit = (unit: NativeLocationOutcome) =>
          writtenUnitKeys.has(nativeUnitKey(unit)) ||
          (nativePlan.length === 0 &&
            (plannedTargets.has(unit.address.path) ||
              unit.aliases.some((alias) => plannedTargets.has(alias))));
        const obstruction = units.find(
          (unit) =>
            writesUnit(unit) && (unit.ownership === "unowned" || unit.ownership === "unverified"),
        );
        const verified = units.filter(
          (unit) =>
            (unit.ownership === "owned" || unit.ownership === "declared") &&
            unit.state === "unchanged",
        );
        const supportedByOwner =
          verified.length > 0 ||
          nativePlan.some(
            (unit) =>
              unit.state === "created" ||
              unit.state === "updated" ||
              ((unit.state === "unchanged" || unit.state === "retained") &&
                (unit.ownership === "owned" || unit.ownership === "declared")),
          );
        if (planned.outcome !== "projected" && !supportedByOwner && obstruction === undefined)
          return planned;
        if (current?.outcome === "unsupported" && !supportedByOwner) return current;
        if (
          observed === undefined ||
          current?.reasonCode === "native-observation-unavailable" ||
          (current?.reasonCode === "native-location-unverified" && !supportedByOwner) ||
          obstruction !== undefined
        )
          return {
            ...planned,
            outcome: "blocked",
            reasonCode:
              obstruction === undefined
                ? "native-observation-unavailable"
                : "native-content-conflict",
            reason:
              obstruction?.reason ??
              current?.reason ??
              "AXM couldn't verify who manages the agent files or settings.",
            nativeUnits: units.map(nativeUnitReference),
          };
        return {
          ...planned,
          outcome: "projected",
          ...(planned.outcome === "unsupported"
            ? {
                reasonCode: "planned-native-unit",
                reason:
                  "AXM found a supported output for this agent. Whether the agent uses it is unverified.",
              }
            : {}),
          nativeUnits: combineNativeLocationOutcomes([
            ...nativePlan,
            ...verified,
            ...units.filter(writesUnit),
          ]).map(nativeUnitReference),
        };
      });
    }),
    Effect.catchTag("AgentOutputStatusUnavailable", (failure) =>
      Effect.succeed(
        generic.map((outcome): AgentOutputStatus =>
          outcome.outcome === "projected"
            ? {
                ...outcome,
                outcome: "blocked",
                reasonCode: "native-observation-unavailable",
                reason: failure.detail,
              }
            : outcome,
        ),
      ),
    ),
  );
};

/**
 * Project the agent output statuses of `operations` for each step of
 * `plan`, keeping the outcomes an owner already supplied. The returned
 * function applies them to a plan derived from `plan`, and leaves that plan
 * unchanged when no operation is planned.
 */
export const projectAgentOutputStatuses = Effect.fnUntraced(function* <Requirements, Output>(
  plan: Plan<Requirements, Output>,
  originalSteps: ReadonlyArray<PlannedJobStep<Requirements, Output>>,
  operations: ReadonlyArray<AgentOutputOperation>,
  configuredAgents: ReadonlyArray<string>,
) {
  const location = yield* WorkspaceLocation;
  const provider = yield* AgentOutputStatusProvider;
  const path = yield* Path.Path;
  const projectedOutcomes = new Map(
    yield* Effect.forEach(
      plan.jobs.flatMap((job) => job.steps),
      (step) =>
        Effect.gen(function* () {
          // Preflight belongs to the subject that supplied it. A grouped step
          // may also include selected subjects without their own observations.
          const owned = step.agentOutputStatuses?.length
            ? step.agentOutputStatuses
            : (step.artifact?.agentOutputStatuses ?? []);
          const partial = owned.length > 0;
          if (partial && (step.subjects?.length ?? 0) < 2) return [step, owned] as const;
          const missing = operations.filter(({ extensionType, name }) => {
            if (!partial && originalSteps.length === 1 && originalSteps[0] === step) return true;
            return (
              step.subjects?.some(
                (subject) =>
                  subject.type === extensionType &&
                  subject.name === name &&
                  subject.unavailable === undefined,
              ) === true &&
              !owned.some(
                (outcome) => outcome.extensionType === extensionType && outcome.name === name,
              )
            );
          });
          if (!missing.length) return [step, owned] as const;
          const locations = step.artifact?.nativeLocations ?? [];
          const targets = new Set(
            (step.artifact?.targets ?? [])
              .filter((target) => target.change !== "unchanged")
              .map((target) => path.resolve(location.baseDir, target.path)),
          );
          const projected = yield* Effect.forEach(missing, (operation) =>
            outcomesFor(
              location.scope,
              provider,
              configuredAgents,
              operation,
              locations,
              targets,
              partial,
            ),
          );
          return [step, [...owned, ...projected.flat()]] as const;
        }),
    ),
  );
  return (target: Plan<Requirements, Output>): Plan<Requirements, Output> =>
    operations.length === 0 ? target : withPlannedAgentOutputStatuses(target, projectedOutcomes);
});

/** A verification failure, carrying the execution whose closures already settled. */
interface VerificationFailure<Output> {
  readonly error: StepFailure;
  readonly attemptedExecution: ExecutedPlan<Output>;
}

/**
 * Verify the agent output statuses of an applied candidate against one
 * fresh readback, keeping the settled commits of `result` on every failure.
 */
export const verifyAgentOutputStatuses = <Output>(
  result: ExecutedPlan<Output>,
  failedStep: CompletedJobStep<Output> | undefined,
  operations: ReadonlyArray<AgentOutputOperation>,
  configuredAgents: ReadonlyArray<string>,
  scope: WorkspaceScope,
  candidateId: string,
) =>
  withPhaseSpan(
    "verification",
    Effect.gen(function* () {
      yield* enterPhase("verification");
      const readbacks = yield* verifyWorkspaceRead(
        observeConfiguredTargets(
          operations
            .filter((operation) => operation.plannedState === "enabled")
            .map((operation) => ({
              type: operation.extensionType,
              name: operation.name,
            })),
          configuredAgents,
        ),
      ).pipe(
        Effect.withSpan("axm.verify.agent-output-statuses", {
          attributes: { "axm.candidate.material-inputs": candidateId },
        }),
        Effect.mapError((failure) =>
          failure._tag === "AgentOutputStatusUnavailable"
            ? new StepFailure({
                category: failure.category,
                detail: failure.detail,
                ...(failure.suggestions === undefined ? {} : { suggestions: failure.suggestions }),
                ...(failure.cause === undefined ? {} : { cause: failure.cause }),
              })
            : workspaceStateReadFailureToStepFailure(failure),
        ),
        Effect.mapError((error): VerificationFailure<Output> => ({
          error,
          // Readback happens after independent closures settle. Preserve
          // those commits even when no postflight observation is available.
          attemptedExecution: result,
        })),
      );
      const currentOutcomes = operations.flatMap((operation) => {
        if (operation.plannedState !== "enabled") {
          return deriveAgentOutputStatuses({
            type: operation.extensionType,
            name: operation.name,
            agentIds: configuredAgents,
            scope,
            state: "current",
            targetState: operation.plannedState,
            installed: false,
          });
        }
        const observed = readbacks.get(
          `${operation.extensionType}:${operation.name}`,
        )?.agentOutputStatuses;
        return (
          observed ??
          deriveAgentOutputStatuses({
            type: operation.extensionType,
            name: operation.name,
            agentIds: configuredAgents,
            scope,
            state: "current",
            targetState: "enabled",
            installed: null,
          })
        );
      });
      const incomplete = currentOutcomes.find(
        ({ outcome }) => outcome === "blocked" || outcome === "failed",
      );
      const failure = incomplete
        ? `Couldn't verify ${incomplete.extensionType} ${incomplete.name} for ${incomplete.agentId}. ${incomplete.reason}`
        : [...readbacks.values()].find((readback) => readback.activationFailure)?.activationFailure;
      const executedWithOutcomes = withExecutedAgentOutputStatuses(result, currentOutcomes);
      // A failed closure already states why its requested output was not realized.
      // Keep fresh per-agent evidence, including for committed siblings, without
      // replacing that typed failure and its recovery with a convergence symptom.
      if (failure !== undefined && failedStep === undefined) {
        return yield* Effect.fail({
          error: new StepFailure({
            category: "conflict",
            detail: failure,
          }),
          attemptedExecution: executedWithOutcomes,
        });
      }
      const verified: ExecutedPlan<Output> = { ...executedWithOutcomes, candidateId };
      return verified;
    }),
  );
