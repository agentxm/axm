/**
 * @agentxm/workspace-kernel/planning public API.
 *
 * Plan execution mechanics: the two-phase candidate orchestration
 * (`prepareExecutionCandidate` then `resolveExecutionCandidate`), plan
 * application, and plan readiness and reconciliation gating. The plan,
 * operation, and failure vocabulary they execute lives in
 * `@agentxm/workspace-kernel/operations`; transactions and the transition lock in
 * `@agentxm/workspace-kernel/settlement`; the composed workspace layer in
 * `@agentxm/workspace-kernel/workspace-state/live`.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

// Apply plan + operation handler registry
export { applyPlan, type OperationHandler } from "./plan/apply-plan.js";

// Candidate preparation and interactive preview/apply resolution over the
// workspace read model: preview, confirmation and apply share one candidate,
// so what a person reads and what is applied are the same decision.
export {
  prepareCompositeChildPlan,
  prepareExecutionCandidate,
  type CompositeChildPlanOptions,
} from "./plan/prepare-candidate.js";
export { resolveExecutionCandidate, type PlanResolutionFailure } from "./plan/resolve-plan.js";
export { describeMcpConnection } from "./plan/execution-declaration.js";
export { executionWithdrawalJudgedRoot } from "./plan/execution-withdrawal.js";

// The plan-execution failure family.
export { planExecutionFailures } from "./plan/step-failure-conversions.js";

export {
  captureExecutionMaterials,
  type ExecutionMaterials,
  isExecutionCandidateFresh,
  type ExecutionCandidate,
} from "./plan/execution-candidate.js";

// Plan readiness and reconciliation gating
// Rendering of the source, registry, and dependency-resolution families
export {
  registrySelectionFailedStepFailure,
  registrySourceUnknownStepFailure,
  resolutionFailures,
  resolutionFailureToStepFailure,
} from "./resolution-step-failure.js";

// External-content access required by candidate resolution.
export { PlanSources, makePlanSources, withRegistryPackageReads } from "./plan/plan-sources.js";
