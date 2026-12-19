import * as Effect from "effect/Effect";
import type { JobStepArtifact, PlannedJobStep } from "@agentxm/workspace-kernel/operations";
import {
  buildUninstallOperation,
  exclusiveMemberRetentionPolicy,
  toStepKey,
  type InstallStepRequirements,
  type StepFailureConversionService,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type UninstallMaterialization,
  HookManager,
  KnowledgeManager,
  McpConnectionManager,
  RuleManager,
  SkillManager,
  SubagentManager,
} from "@agentxm/workspace-kernel/materialization";
import type {
  ExtensionTarget,
  PackExtensionTarget,
} from "@agentxm/workspace-kernel/workspace-state";

/** A Pack member: any extension a Pack can require except another Pack. */
export type PackMemberTarget = Exclude<ExtensionTarget, PackExtensionTarget>;

/** The managers that withdraw each kind of Pack member. */
export type PackMemberManagers =
  | SkillManager
  | SubagentManager
  | McpConnectionManager
  | RuleManager
  | HookManager
  | KnowledgeManager;

/** How a withdrawal reports itself as a member row of its closure. */
export interface MemberWithdrawalReport {
  /** Workspace-relative path of the member's acquired package. */
  readonly path: string;
  readonly scope: JobStepArtifact["scope"];
  /** The accepted version the member leaves, when it has one. */
  readonly previousVersion?: string;
}

/** What the withdrawal settled for the member's package, as the row describes it. */
const withdrawalArtifact = (
  report: MemberWithdrawalReport,
  canonical: string,
): JobStepArtifact => ({
  path: report.path,
  scope: report.scope,
  change: "removed",
  ...(report.previousVersion === undefined ? {} : { previousVersion: report.previousVersion }),
  ...(canonical === "retained-by-component"
    ? {
        references: [
          {
            path: report.path,
            state: "retained",
            reason: "another accepted resolution still uses this package",
          },
        ],
      }
    : canonical === "preserved-authored"
      ? {
          references: [
            { path: report.path, state: "retained", reason: "workspace-authored source" },
          ],
        }
      : {}),
});

/**
 * Withdraw a Pack member no other desired route reaches, as one child of its
 * Pack's closure. Uninstalling the Pack and moving it to a manifest that no
 * longer requires the member share this step, so the member leaves the same
 * way whichever change removed its last route: its owned file outputs,
 * accepted resolution, and acquired package go, while native MCP and Hook
 * registrations remain, and the closure renders aggregate instruction units
 * once. The step locates what the member owns through its Pack route, so it
 * runs before the closure retires or replaces that route. With a `report`,
 * the closure lists the withdrawal as one of its member rows.
 */
export const exclusiveMemberWithdrawal = Effect.fnUntraced(function* (
  target: PackMemberTarget,
  toStepFailure: StepFailureConversionService["toStepFailure"],
  report?: MemberWithdrawalReport,
): Effect.fn.Return<PlannedJobStep<InstallStepRequirements>, never, PackMemberManagers> {
  // The Pack owns the projection capability. Its members can withdraw only
  // their own content. Losing a route does not authorize native cleanup.
  const withdraw = <T extends PackMemberTarget, Facts>(
    member: T,
    {
      observedProjectionPlans: _plans,
      ...content
    }: UninstallMaterialization<T, Facts, ExtensionManagerFailure, ManagerRequirements>,
  ) => ({
    ...buildUninstallOperation(content, exclusiveMemberRetentionPolicy, {
      target: member,
      toStepFailure,
      ...(member.type === "mcp-server" || member.type === "hook"
        ? { nativeCleanup: "retain" as const }
        : {}),
      ...(report === undefined
        ? {}
        : {
            buildArtifact: ({ settlement }) =>
              Effect.succeed(withdrawalArtifact(report, settlement.canonical)),
          }),
    }),
    key: toStepKey(member),
  });
  switch (target.type) {
    case "skill":
      return withdraw(target, yield* SkillManager);
    case "subagent":
      return withdraw(target, yield* SubagentManager);
    case "mcp-server":
      return withdraw(target, yield* McpConnectionManager);
    case "rule":
      return withdraw(target, yield* RuleManager);
    case "hook":
      return withdraw(target, yield* HookManager);
    case "knowledge":
      return withdraw(target, yield* KnowledgeManager);
  }
});
