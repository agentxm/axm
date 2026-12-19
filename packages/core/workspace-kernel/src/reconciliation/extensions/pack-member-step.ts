/**
 * One member of a Pack graph transition — the same step whether the Pack is
 * being installed, updated, or recovered by sync.
 *
 * A member is acquired without writing its own settings entry, because the
 * Pack's dependency map already declares it, and without validating its
 * observable projection on its own, because the enclosing transition renders
 * every shared aggregate once at the end. What differs per surface is passed
 * in: whether an agent that cannot accept the member refuses the closure, and
 * whether accepted content is re-acquired even when it is still usable.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import type { KnowledgeExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/knowledge";
import type { McpServerExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import type { RuleExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/rule";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import type { SubagentExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/subagent";

import { DesiredStateReader, WorkspaceLocation } from "../../workspace-state/index.js";
import {
  HookManager,
  KnowledgeManager,
  McpConnectionManager,
  NO_MATERIALIZATION_OBSERVATION,
  RuleManager,
  SkillManager,
  SubagentManager,
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type MaterializationObservation,
  type McpConnectionInstallRequirements,
} from "../../materialization/index.js";
import {
  plannedPackageSource,
  type JobStepArtifact,
  type PlannedJobStep,
  type StepFailure,
} from "../../operations/index.js";
import { extensionRefLifecycleWarnings } from "../../resolution/index.js";
import { registrySourceArtifact } from "./registry-source-artifact.js";
import {
  buildInstallOperation,
  extensionRefRegistryLifecycle,
  toLabelWithCompanions,
  type CallerStepFailure,
  type InstallArtifactPresentation,
  type RecipeRequirements,
} from "./operations.js";

/** What a member step declares: its manager, the recipe, and the MCP install route. */
export type PackMemberStepRequirements =
  ManagerRequirements | RecipeRequirements | McpConnectionInstallRequirements;

export type PackMemberRef =
  | SkillExtensionRef
  | McpServerExtensionRef
  | SubagentExtensionRef
  | RuleExtensionRef
  | HookExtensionRef
  | KnowledgeExtensionRef;

export interface PackMemberStepArgs {
  readonly change: JobStepArtifact["change"];
  /** Reconcile this derived member without a containing Pack projection pass. */
  readonly standalone?: boolean;
  readonly ref: PackMemberRef;
  /** The accepted version this member leaves, when its planner read one. */
  readonly previousVersion?: string | undefined;
  readonly authorizeDistributionSelection?: boolean;
  readonly nativeInsertionEligible?: boolean;
  /**
   * Whether an agent that cannot accept the member refuses the whole closure.
   * Install and update are strict; sync and recovery degrade and report.
   */
  readonly strictAgentSync: boolean;
  readonly desiredEnabled?: boolean;
  /** Re-acquire canonical content even when the accepted content is usable. */
  readonly force?: boolean;
  readonly toStepFailure: (failure: CallerStepFailure<ExtensionManagerFailure>) => StepFailure;
}

const memberPresentation = (args: {
  readonly ref: ExtensionRef;
  readonly scope: JobStepArtifact["scope"];
  readonly change: JobStepArtifact["change"];
  readonly previousVersion?: string | undefined;
  readonly observation: Effect.Effect<
    MaterializationObservation,
    ExtensionManagerFailure,
    ManagerRequirements
  >;
}): Effect.Effect<InstallArtifactPresentation, ExtensionManagerFailure, ManagerRequirements> =>
  args.observation.pipe(
    Effect.map(({ agents, nativeLocations, agentOutputStatuses }) => ({
      ...registrySourceArtifact(args),
      agents,
      ...(agentOutputStatuses === undefined ? {} : { agentOutputStatuses }),
      ...(nativeLocations === undefined ? {} : { nativeLocations }),
    })),
  );

/** Build the closure for one Pack member. */
export const buildPackMemberStep: (
  args: PackMemberStepArgs,
) => Effect.Effect<
  PlannedJobStep<PackMemberStepRequirements>,
  never,
  | HookManager
  | KnowledgeManager
  | McpConnectionManager
  | RuleManager
  | SkillManager
  | SubagentManager
  | WorkspaceLocation
  | ManagerRequirements
> = Effect.fn("Reconciliation.buildPackMemberStep")(function* (args: PackMemberStepArgs) {
  const location = yield* WorkspaceLocation;
  const { ref, toStepFailure } = args;
  const { previousVersion } = args;
  const planned = registrySourceArtifact({
    ref,
    scope: location.scope,
    change: args.change,
    previousVersion,
  });
  const common = {
    plannedArtifact: planned,
    toStepFailure,
    ...(args.nativeInsertionEligible === undefined
      ? {}
      : { nativeInsertionEligible: args.nativeInsertionEligible }),
    ...(args.standalone === true ? {} : { enclosingClosure: "pack" as const }),
    ...(args.force === undefined ? {} : { force: args.force }),
  } as const;
  // Shared aggregate observations belong after every contributor is materialized.
  const canonical = ({ change }: { readonly change: JobStepArtifact["change"] }) =>
    Effect.succeed(registrySourceArtifact({ ref, scope: location.scope, change, previousVersion }));
  const materialized = ({
    change,
    materialization,
  }: {
    readonly change: JobStepArtifact["change"];
    readonly materialization: Option.Option<{ readonly observation: MaterializationObservation }>;
  }) =>
    memberPresentation({
      ref,
      scope: location.scope,
      change,
      previousVersion,
      observation: Effect.succeed(
        Option.match(materialization, {
          onNone: () => NO_MATERIALIZATION_OBSERVATION,
          onSome: (facts) => facts.observation,
        }),
      ),
    });

  switch (ref.type) {
    case "skill":
      return buildInstallOperation(yield* SkillManager, {
        ...common,
        ref,
        buildArtifact: materialized,
      });
    case "subagent": {
      const manager = yield* SubagentManager;
      const inspection = yield* Effect.result(
        Effect.gen(function* () {
          const graph = yield* DesiredStateReader.graph;
          const enabled =
            args.desiredEnabled ??
            graph.nodes.find((node) => node.type === "subagent" && node.name === ref.subagent.name)
              ?.enabled ??
            true;
          const outcomes = yield* manager.agentOutputStatusesForRef(ref, "projected", {
            validateDestinations: enabled,
          });
          return { enabled, outcomes };
        }),
      );
      const step = buildInstallOperation(manager, { ...common, ref, buildArtifact: materialized });
      if (Result.isFailure(inspection))
        return {
          ...step,
          readiness: "error",
          errorMessage: toStepFailure(inspection.failure).detail,
        };
      const { enabled, outcomes } = inspection.success;
      const selectedStep = enabled
        ? step
        : buildInstallOperation(
            { ...manager, materializeInstall: manager.acquireCanonical },
            {
              ...common,
              ref,
              buildArtifact: materialized,
            },
          );
      const { proposal: _proposal, ...selected } = selectedStep;
      const presentation = {
        agentOutputStatuses: outcomes,
        artifact: {
          path: ref.subagent.name,
          scope: location.scope,
          change: args.change,
          agentOutputStatuses: outcomes,
        },
      };
      if (
        args.strictAgentSync &&
        enabled &&
        outcomes.length > 0 &&
        !outcomes.some(
          (outcome) => outcome.outcome === "projected" || outcome.outcome === "current",
        )
      )
        return {
          ...selected,
          ...presentation,
          readiness: "error",
          errorMessage: `No configured runtime can realize subagent ${ref.subagent.name}: ${outcomes.map((outcome) => `${outcome.agentId}: ${outcome.reason}`).join("; ")}`,
        };
      return { ...selected, ...presentation };
    }
    case "rule": {
      const manager = yield* RuleManager;
      return buildInstallOperation(manager, {
        ...common,
        ref,
        buildArtifact: canonical,
      });
    }
    case "hook": {
      const manager = yield* HookManager;
      return buildInstallOperation(manager, {
        ...common,
        ref,
        buildArtifact: canonical,
      });
    }
    case "knowledge":
      return buildInstallOperation(yield* KnowledgeManager, {
        ...common,
        ref,
        buildArtifact: canonical,
      });
    case "mcp-server": {
      const manager = yield* McpConnectionManager;
      const base = {
        key: `mcp-server:${ref.server.name}`,
        ...(ref.refType === "workspace" ? {} : { packageSources: [plannedPackageSource(ref)] }),
        artifact: planned,
        ...(args.authorizeDistributionSelection === true
          ? {
              executionPreferences: [
                {
                  type: "mcp-server" as const,
                  name: ref.server.name,
                  authorizeDistributionSelection: true,
                },
              ],
            }
          : {}),
        label: toLabelWithCompanions(
          { type: "mcp-server", name: ref.server.name },
          ref.refType === "registry" ? ref.packages : [],
        ),
        run: manager
          .installConnection({
            name: "install-mcp-server",
            args: {
              ref,
              ...(args.authorizeDistributionSelection === undefined
                ? {}
                : { authorizeDistributionSelection: args.authorizeDistributionSelection }),
              ...(args.nativeInsertionEligible === undefined
                ? {}
                : { nativeInsertionEligible: args.nativeInsertionEligible }),
              force: args.force === true,
              strictAgentSync: Option.some(args.strictAgentSync),
            },
          })
          .pipe(Effect.mapError(toStepFailure)),
      };
      const warnings = extensionRefLifecycleWarnings(ref);
      const registryLifecycle = extensionRefRegistryLifecycle(ref);
      return warnings.length === 0
        ? ({
            ...base,
            readiness: "ready",
            ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
          } satisfies PlannedJobStep<PackMemberStepRequirements>)
        : ({
            ...base,
            readiness: "warn",
            warnings: warnings,
            ...(registryLifecycle === undefined ? {} : { registryLifecycle }),
          } satisfies PlannedJobStep<PackMemberStepRequirements>);
    }
  }
});
