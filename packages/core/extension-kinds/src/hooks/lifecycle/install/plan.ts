/**
 * Installing hook extensions.
 *
 * A hook becomes observable through each agent's own hook configuration, so
 * its planned artifact is the set of agent output statuses, and an agent
 * that cannot accept the hook blocks the closure rather than failing mid-way.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import {
  LockfileReader,
  WorkspaceLocation,
  acquiredExtensionDisplayPath,
  acquiredExtensionDisplayPathFromLockEntry,
  acquiredRootDisplayPath,
  lockEntryVersion,
  DesiredStateReader,
  type HookLockEntry,
} from "@agentxm/workspace-kernel/workspace-state";

import * as Option from "effect/Option";

import {
  HookManager,
  type RuleManager,
  type KnowledgeManager,
} from "@agentxm/workspace-kernel/materialization";
import type { NativeLocationOutcome } from "@agentxm/workspace-kernel/locations";
import {
  buildInstallOperation,
  prepareHookProjection,
  installProjectionOptions,
  directInstallProjection,
  forecastInstallChange,
  observeSatisfiedInstall,
  type InstallArtifactPresentation,
  kernelFailureToStepFailure,
  type InstallStepRequirements,
  type ResolvedInstallRef,
} from "@agentxm/workspace-kernel/reconciliation";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import { type HookConfigurationValues } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import {
  operationPresentation,
  type JobStepArtifact,
  type JobStepArtifactTarget,
  type Plan,
  type PlannedJobStep,
  type ArtifactChange,
  type AgentOutputStatus,
  installRefused,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import { HookDefinitionInvalid } from "../../errors.js";
import { captureAgentOutputAuthority } from "@agentxm/workspace-kernel/projection";

/** Hook extensions the request selected. */
export interface HookInstallIntent {
  readonly configuration?: HookConfigurationValues;
  readonly refs: ReadonlyArray<ResolvedInstallRef<HookExtensionRef>>;
}

const hookRefArtifactPath = (ref: HookExtensionRef, scope: JobStepArtifact["scope"]): string =>
  ref.refType === "workspace"
    ? ref.location
    : acquiredExtensionDisplayPath(acquiredRootDisplayPath(scope), ref, "hooks", ref.name);

const hookInstallArtifactPath = (entry: HookLockEntry, scope: JobStepArtifact["scope"]): string =>
  acquiredExtensionDisplayPathFromLockEntry(
    acquiredRootDisplayPath(scope),
    entry,
    "hooks",
    entry.identity.name,
  );

/** What an applied hook install presents, from its accepted lock entry. */
const hookInstallArtifact = (args: {
  readonly lockEntry: HookLockEntry;
  readonly scope: JobStepArtifact["scope"];
  readonly agents: ReadonlyArray<string>;
  readonly targets: ReadonlyArray<JobStepArtifactTarget>;
  readonly agentOutputStatuses?: ReadonlyArray<AgentOutputStatus>;
  readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
}): InstallArtifactPresentation => {
  const version = lockEntryVersion(args.lockEntry);
  return {
    path: hookInstallArtifactPath(args.lockEntry, args.scope),
    scope: args.scope,
    agents: args.agents,
    ...(version === undefined ? {} : { version }),
    ...(args.agentOutputStatuses === undefined
      ? {}
      : { agentOutputStatuses: args.agentOutputStatuses }),
    ...(args.nativeLocations === undefined ? {} : { nativeLocations: args.nativeLocations }),
    ...(args.targets.length === 0 ? {} : { fileCount: args.targets.length, targets: args.targets }),
  };
};

/** The closures a settled hook intent becomes. */
export const planHookInstall: (
  intent: HookInstallIntent,
) => Effect.Effect<
  Plan<InstallStepRequirements>,
  OperationRefused,
  InstallStepRequirements | HookManager | RuleManager | KnowledgeManager
> = Effect.fnUntraced(function* (intent: HookInstallIntent) {
  const configuredRef = intent.refs[0];
  if (
    intent.configuration !== undefined &&
    (intent.refs.length !== 1 || configuredRef === undefined)
  )
    return yield* installRefused({
      category: "validation",
      detail: "Hook configuration requires exactly one selected Hook extension.",
    });
  const hookConfigurations =
    intent.configuration === undefined || configuredRef === undefined
      ? undefined
      : new Map([[configuredRef.ref.hook.name, intent.configuration]]);
  const location = yield* WorkspaceLocation;
  const hookManager = yield* HookManager;
  const priorGraph = yield* DesiredStateReader.graph.pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "validation",
        detail: "Cannot establish prior Hook desired state",
        cause,
      }),
    ),
  );
  const priorAuthority = yield* captureAgentOutputAuthority().pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "validation",
        detail: "Cannot establish prior Hook output authority",
        cause,
      }),
    ),
  );
  const refs = intent.refs.map(({ ref }) => ref);
  const nativeProjection = installProjectionOptions(priorGraph, priorAuthority, refs);
  const { exposure, acceptedContent, writerRoutes, preparedManifests } =
    yield* prepareHookProjection(
      hookManager,
      refs,
      {
        ...nativeProjection,
        ...(hookConfigurations === undefined ? {} : { hookConfigurations }),
      },
      priorGraph,
      refs,
    ).pipe(
      Effect.mapError((cause) =>
        installRefused({
          category: "validation",
          detail:
            cause instanceof HookDefinitionInvalid
              ? cause.detail
              : "Hook native locations cannot realize the proposed content",
          cause,
        }),
      ),
    );
  const exposureRefs = yield* Effect.fromResult(exposure).pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "conflict",
        detail: "Cannot establish every source exposed by the Hook projection",
        cause,
      }),
    ),
  );
  const projection = directInstallProjection({
    manager: hookManager,
    options: nativeProjection,
    type: "hook",
    scope: location.scope,
    refs,
    exposureRefs,
    key: "projection:hook:units",
    label: "hook projections",
    message: "Rendered installed Hooks from the complete contributor set",
  });
  const memberSteps = yield* Effect.forEach(
    intent.refs,
    ({ ref, versionRange }) =>
      Effect.gen(function* () {
        const declaration = { name: ref.hook.name, versionRange };
        const satisfied =
          intent.configuration === undefined &&
          priorGraph.nodes.some((node) => node.type === "hook" && node.name === ref.hook.name) &&
          Option.isSome(yield* observeSatisfiedInstall({ ref, declaration }, "plan"));
        const installedBefore =
          satisfied ||
          (yield* hookManager.isInstalled({
            target: { type: "hook", name: ref.hook.name },
          }));
        // Keep the selected routes and the manifest decoded from the local
        // package or integrity-checked Registry release through outcome rendering.
        const agentOutputStatuses =
          hookManager.agentOutputStatusesForRef === undefined
            ? []
            : yield* hookManager.agentOutputStatusesForRef(ref, "projected", {
                ...(intent.configuration === undefined
                  ? {}
                  : { configuration: intent.configuration }),
                ...(acceptedContent === undefined ? {} : { acceptedContent }),
                ...(writerRoutes === undefined ? {} : { writerRoutes }),
                ...(preparedManifests === undefined ? {} : { preparedManifests }),
              });
        const previewPath = hookRefArtifactPath(ref, location.scope);
        // The planner forecasts the change; execution replaces the forecast
        // with what the transition observed.
        const forecast: ArtifactChange = satisfied
          ? "unchanged"
          : forecastInstallChange({ installedBefore });
        const previewArtifact = {
          path: previewPath,
          scope: location.scope,
          agents: agentOutputStatuses
            .filter(({ outcome }) => outcome !== "blocked")
            .map(({ agentId }) => agentId),
          ...(ref.refType === "registry" || ref.refType === "workspace"
            ? { version: ref.version }
            : {}),
          change: forecast,
          agentOutputStatuses,
          targets: Array.from(
            new Map(
              agentOutputStatuses.flatMap((outcome) =>
                outcome.path === undefined
                  ? []
                  : [
                      [
                        outcome.path,
                        {
                          path: outcome.path,
                          change: forecast,
                          agentIds: agentOutputStatuses
                            .filter(({ path }) => path === outcome.path)
                            .map(({ agentId }) => agentId),
                        },
                      ] as const,
                    ],
              ),
            ).values(),
          ),
        } satisfies JobStepArtifact;
        const operation = buildInstallOperation(hookManager, {
          toStepFailure: kernelFailureToStepFailure,
          ref,
          projectionExposureRefs: exposureRefs,
          plannedArtifact: previewArtifact,
          declaration,
          ...(intent.configuration === undefined
            ? {}
            : { hookConfiguration: intent.configuration }),
          ...projection.member,
          message: `Installed ${ref.hook.name}`,
          buildArtifact: ({ change }) =>
            Effect.gen(function* () {
              const materialization = yield* hookManager.aggregateProjectionObservation;
              // The applied outcomes read the package as it is after the write.
              const appliedOutcomes =
                hookManager.agentOutputStatusesForRef === undefined
                  ? []
                  : yield* hookManager.agentOutputStatusesForRef(ref, "current");
              const currentLockEntry = yield* (yield* LockfileReader)
                .entry("hook", ref.hook.name)
                .pipe(Effect.catch(() => Effect.succeed(Option.none())));
              if (Option.isNone(currentLockEntry)) {
                const path = hookRefArtifactPath(ref, location.scope);
                return {
                  path,
                  scope: location.scope,
                  ...(ref.refType === "registry" || ref.refType === "workspace"
                    ? { version: ref.version }
                    : {}),
                  agents: materialization.agents,
                  agentOutputStatuses: appliedOutcomes,
                  ...(materialization.nativeLocations === undefined
                    ? {}
                    : { nativeLocations: materialization.nativeLocations }),
                  targets:
                    materialization.targets.length === 0
                      ? [{ path, change }]
                      : materialization.targets.map((target) => ({ ...target, change })),
                } satisfies InstallArtifactPresentation;
              }
              return hookInstallArtifact({
                lockEntry: currentLockEntry.value,
                scope: location.scope,
                agents: materialization.agents,
                agentOutputStatuses: appliedOutcomes,
                ...(materialization.nativeLocations === undefined
                  ? {}
                  : { nativeLocations: materialization.nativeLocations }),
                targets: materialization.targets.map((target) => ({ ...target, change })),
              });
            }),
        });
        // An agent that cannot accept this hook is a projection fact, so the
        // closure is refused before it writes rather than failing part-way.
        const blocked = agentOutputStatuses.filter(({ outcome }) => outcome === "blocked");
        if (blocked.length > 0) {
          return {
            ...(operation.key === undefined ? {} : { key: operation.key }),
            subjects: [{ type: "hook", name: ref.hook.name }],
            label: operation.label,
            readiness: "error",
            errorMessage: blocked.map(({ agentId, reason }) => `${agentId}: ${reason}`).join("; "),
            artifact: previewArtifact,
          } satisfies PlannedJobStep<InstallStepRequirements>;
        }
        return operation;
      }).pipe(
        Effect.mapError((cause) =>
          installRefused({
            category: "internal",
            detail: `Hook install planning failed for ${ref.hook.name}`,
            cause,
          }),
        ),
      ),
    { concurrency: 1 },
  );
  return {
    _tag: "Plan",
    name: "Install hooks",
    description: Option.some("Install hook extension"),
    presentation: operationPresentation(
      { imperative: "install", past: "Installed", gerund: "Installing" },
      "hook",
    ),
    jobs: [{ concurrency: 1, steps: [...memberSteps, ...projection.steps] }],
  } satisfies Plan<InstallStepRequirements>;
});
