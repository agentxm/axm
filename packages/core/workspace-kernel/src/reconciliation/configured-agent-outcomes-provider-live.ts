/**
 * Extension-manager-backed implementation of the workspace-state
 * `ConfiguredAgentOutcomesProvider` port.
 *
 * Extension managers own current per-agent observations; proposed lifecycle
 * outcomes belong to the prepared plan. Application
 * composition wires this layer over the managers and the step-failure
 * conversion it provides, so plan resolutions embed byte-identical step
 * failures on either side of the seam.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Option from "effect/Option";
import { RegistryClientFactory } from "@agentxm/registry-client";
import { formatFqn } from "@agentxm/extension-model/unstable/extensions/fqn";
import {
  CodingAgentRepository,
  CurrentCanonicalObservationHandoff,
  observeConfiguredSkillLocations,
  observeObservedInstructionSurfacePlans,
  inspectDesiredMcpServer,
} from "../projection/index.js";
import { NativeWriteAuthority } from "../agent-adapters/index.js";
import {
  ConfiguredAgentOutcomesProvider,
  workspaceReadPhaseFor,
  ConfiguredAgentOutcomesUnavailable,
  DesiredStateReader,
  usableAcceptedCanonicalFrom,
  usableAcceptedCanonicalRef,
  computeExtensionPathsForLayout,
  extensionPathSourceFromLockEntry,
  LockfileReader,
  SettingsReader,
  type ConfiguredAgentOutcomesRequest,
  type ConfiguredExtensionObservation,
  WorkspaceLocation,
} from "../workspace-state/index.js";
import {
  HookManager,
  SubagentManager,
  RuleManager,
  KnowledgeManager,
} from "../materialization/index.js";
import {
  NativeEntryRemoval,
  nativeUnitReference,
  combineNativeLocationOutcomes,
  type NativeLocationOutcome,
} from "../locations/index.js";
import type { ConfiguredAgentOutcome } from "../operations/index.js";
import { StepFailureConversion } from "./step-failure-conversion.js";

/** A kind's reason followed by the observation's, as separate sentences. */
const joinedReason = (kind: string, observed: string): string =>
  `${kind}${/[.!?]$/u.test(kind) ? "" : "."} ${observed}`;

export const ConfiguredAgentOutcomesProviderLive = Layer.effect(
  ConfiguredAgentOutcomesProvider,
  Effect.gen(function* () {
    const adapter = yield* StepFailureConversion;
    const hookManager = yield* HookManager;
    // The provider's members answer with no requirements of their own, so this
    // layer is the boundary that composes what the manager needs.
    const settings = yield* SettingsReader;
    const locks = yield* LockfileReader;
    const desired = yield* DesiredStateReader;
    const liveFileSystem = yield* FileSystem.FileSystem;
    const location = yield* WorkspaceLocation;
    const managerLayer = Layer.mergeAll(
      Layer.succeed(CodingAgentRepository, yield* CodingAgentRepository),
      Layer.succeed(Path.Path, yield* Path.Path),
      Layer.succeed(NativeEntryRemoval, yield* NativeEntryRemoval),
      Layer.succeed(RegistryClientFactory, yield* RegistryClientFactory),
      Layer.succeed(NativeWriteAuthority, yield* NativeWriteAuthority),
      Layer.succeed(WorkspaceLocation, location),
    );
    const managerLayerFor = (request: ConfiguredAgentOutcomesRequest) =>
      Layer.unwrap(
        Effect.gen(function* () {
          const phase = yield* workspaceReadPhaseFor(location);
          const readers = request.readers ?? phase?.readers;
          return Layer.mergeAll(
            managerLayer,
            Layer.succeed(FileSystem.FileSystem, phase?.fileSystem ?? liveFileSystem),
            Layer.succeed(SettingsReader, readers?.settings ?? settings),
            Layer.succeed(LockfileReader, readers?.locks ?? locks),
            Layer.succeed(DesiredStateReader, readers?.desired ?? desired),
          );
        }),
      );
    const mapFailure = (failure: Parameters<typeof adapter.toStepFailure>[0]) => {
      const step = adapter.toStepFailure(failure);
      return new ConfiguredAgentOutcomesUnavailable({
        category: step.category,
        detail: step.detail,
        ...(step.suggestions === undefined ? {} : { suggestions: step.suggestions }),
        ...(step.cause === undefined ? {} : { cause: step.cause }),
      });
    };
    /**
     * The usable accepted ref of a Subagent row. A row that carries the
     * observation its caller made of the same desired node and accepted row
     * derives the ref from it; any other row observes the package itself.
     */
    const acceptedSubagentRef = (row: ConfiguredAgentOutcomesRequest["rows"][number]) =>
      Effect.gen(function* () {
        const observe = usableAcceptedCanonicalRef({ type: "subagent", name: row.name });
        const prepared = row.acceptedCanonical;
        if (prepared === undefined) return yield* observe;
        const desired = (yield* DesiredStateReader.graph).nodes.find(
          (node) => node.type === "subagent" && node.name === row.name,
        );
        if (desired === undefined || desired !== prepared.desired) return yield* observe;
        const accepted = yield* LockfileReader.acceptedEntry(desired.type, desired.name);
        if (Option.getOrUndefined(accepted) !== prepared.accepted) return yield* observe;
        return Option.map(yield* usableAcceptedCanonicalFrom(prepared), (usable) => usable.ref);
      });
    const subagents = yield* SubagentManager;
    const rules = yield* RuleManager;
    const knowledge = yield* KnowledgeManager;
    const fromNative = (
      request: ConfiguredAgentOutcomesRequest,
      name: string,
      nativeLocations: ReadonlyArray<NativeLocationOutcome>,
    ): ConfiguredExtensionObservation => ({
      nativeLocations,
      agentOutcomes: request.agentIds.map((agentId): ConfiguredAgentOutcome => {
        const units = nativeLocations.filter((unit) => unit.configuredConsumers.includes(agentId));
        const current =
          units.length > 0 &&
          units.every(
            (unit) =>
              (unit.ownership === "owned" || unit.ownership === "declared") &&
              unit.state === "unchanged",
          );
        return {
          extensionType: request.type,
          name,
          agentId,
          outcome: current ? "current" : units.length === 0 ? "not-applicable" : "blocked",
          reasonCode: current
            ? "verified-native-unit"
            : units.length === 0
              ? "no-applicable-native-unit"
              : "native-projection-not-current",
          reason: current
            ? "The agent files match the configuration. AXM cannot confirm which files the agent uses."
            : units.length === 0
              ? "No matching files or settings were found for this agent."
              : "Agent files or settings are missing, outside AXM control, or different from the configuration.",
          nativeUnits: units.map(nativeUnitReference),
        };
      }),
    });
    /**
     * Hand the contributor selection of one projection the canonical
     * observations the request's rows carry from the active observation phase
     * this call runs in; without any, the selection observes for itself.
     */
    const withRowObservations =
      (request: ConfiguredAgentOutcomesRequest) =>
      <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        Effect.gen(function* () {
          const phase = yield* workspaceReadPhaseFor(location);
          if (phase === undefined || !phase.observations) return yield* effect;
          const captures = request.rows.flatMap((row) =>
            row.canonicalObservation?.phase === phase ? [row.canonicalObservation] : [],
          );
          if (captures.length === 0) return yield* effect;
          return yield* Effect.provideService(effect, CurrentCanonicalObservationHandoff, {
            phase,
            fileSystem: phase.fileSystem,
            observed: (desired) =>
              Option.map(
                Option.fromUndefinedOr(captures.find((capture) => capture.desired === desired)),
                ({ accepted, layout, observation, manifest }) => ({
                  accepted,
                  layout,
                  observation,
                  manifest,
                }),
              ),
          });
        });
    const aggregate =
      (manager: Pick<typeof hookManager, "observedProjectionPlans">) =>
      (request: ConfiguredAgentOutcomesRequest) =>
        Effect.gen(function* () {
          const observed = yield* manager
            .observedProjectionPlans(
              {
                configuredAgents: request.agentIds,
                ...(request.desiredGraph === undefined
                  ? {}
                  : { desiredGraph: request.desiredGraph }),
              },
              (plans) =>
                observeObservedInstructionSurfacePlans(plans, {
                  view: "current",
                  configuredAgents: request.agentIds,
                }),
            )
            .pipe(withRowObservations(request));
          const graph = request.desiredGraph ?? (yield* DesiredStateReader.graph);
          const accepted = yield* (yield* LockfileReader).entries(request.type);
          return new Map(
            request.rows.map((row) => {
              const identity = graph.nodes.find(
                (node) => node.type === request.type && node.name === row.name,
              )?.identity;
              const acceptedIdentity = accepted[row.name]?.identity;
              const fqn =
                identity === undefined || identity.authority === "inline"
                  ? undefined
                  : (identity.fqn ??
                    (acceptedIdentity?.owner === undefined
                      ? undefined
                      : formatFqn({
                          owner: acceptedIdentity.owner,
                          type: request.type,
                          name: acceptedIdentity.name,
                        })));
              const related = observed.filter(
                (observation) =>
                  fqn !== undefined &&
                  (observation.expectedContributors.includes(fqn) ||
                    observation.observedContributors?.includes(fqn)),
              );
              const nativeLocations = combineNativeLocationOutcomes(
                related.flatMap((observation) =>
                  (observation.nativeLocations ?? []).map((unit): NativeLocationOutcome =>
                    unit.policyReasons.includes("instruction-propagation")
                      ? !observation.current &&
                        unit.ownership === "owned" &&
                        unit.state === "unchanged"
                        ? {
                            ...unit,
                            state: "blocked",
                            reason:
                              "The copied instruction content's contributor region differs from desired state.",
                          }
                        : unit
                      : {
                          ...unit,
                          ownership: !observation.present ? "absent" : unit.ownership,
                          state: observation.current
                            ? "unchanged"
                            : observation.present
                              ? "blocked"
                              : "absent",
                        },
                  ),
                ),
              );
              return [row.name, fromNative(request, row.name, nativeLocations)] as const;
            }),
          );
        }).pipe(Effect.provide(managerLayerFor(request)), Effect.mapError(mapFailure));
    return {
      byExtensionType: {
        rule: aggregate(rules),
        knowledge: aggregate(knowledge),
        hook: (request: ConfiguredAgentOutcomesRequest) =>
          Effect.gen(function* () {
            const observations = yield* aggregate(hookManager)(request);
            const capabilityOutcomes =
              hookManager.configuredAgentOutcomes === undefined
                ? []
                : yield* hookManager
                    .configuredAgentOutcomes(request.state)
                    .pipe(Effect.provide(managerLayerFor(request)), Effect.mapError(mapFailure));
            return new Map(
              [...observations].map(([name, observed]) => [
                name,
                {
                  ...observed,
                  agentOutcomes: observed.agentOutcomes.map((verified) => {
                    const capability = capabilityOutcomes.find(
                      (outcome) => outcome.name === name && outcome.agentId === verified.agentId,
                    );
                    if (capability === undefined) return verified;
                    return capability.outcome === "current" || capability.outcome === "projected"
                      ? {
                          ...capability,
                          outcome: verified.outcome,
                          reasonCode:
                            verified.outcome === "blocked"
                              ? verified.reasonCode
                              : capability.reasonCode,
                          reason: joinedReason(capability.reason, verified.reason),
                          nativeUnits: verified.nativeUnits,
                        }
                      : { ...capability, nativeUnits: verified.nativeUnits };
                  }),
                },
              ]),
            );
          }),
        subagent: (request: ConfiguredAgentOutcomesRequest) =>
          Effect.gen(function* () {
            const manager = subagents;
            const refs = yield* manager.listMaterializable();
            const rows = yield* Effect.forEach(request.rows, (row) =>
              Effect.gen(function* () {
                const authored = refs.find((candidate) => candidate.subagent.name === row.name);
                const accepted =
                  authored === undefined ? yield* acceptedSubagentRef(row) : Option.none();
                const ref =
                  authored ??
                  (Option.isSome(accepted) && accepted.value.type === "subagent"
                    ? accepted.value
                    : undefined);
                const observed =
                  ref === undefined
                    ? undefined
                    : yield* manager.projectionObservation(ref, {
                        remainingAgents: request.agentIds,
                      });
                const locations = (observed?.nativeLocations ?? []).map(
                  (unit): NativeLocationOutcome => ({
                    ...unit,
                    state:
                      unit.ownership === "absent"
                        ? "absent"
                        : unit.state === "unchanged" && unit.ownership === "owned"
                          ? "unchanged"
                          : "blocked",
                  }),
                );
                const verified = fromNative(request, row.name, locations);
                return [
                  row.name,
                  {
                    ...verified,
                    ...(observed?.retainedRows === undefined
                      ? {}
                      : { retainedRows: observed.retainedRows }),
                    agentOutcomes: verified.agentOutcomes.map((current) => {
                      const selected = observed?.agentOutcomes.find(
                        (outcome) => outcome.agentId === current.agentId,
                      );
                      if (selected === undefined) return current;
                      return selected.outcome === "current" || selected.outcome === "projected"
                        ? {
                            ...selected,
                            outcome: current.outcome,
                            reasonCode:
                              current.outcome === "blocked"
                                ? current.reasonCode
                                : selected.reasonCode,
                            reason: joinedReason(selected.reason, current.reason),
                            nativeUnits: current.nativeUnits,
                          }
                        : { ...selected, nativeUnits: current.nativeUnits };
                    }),
                  },
                ] as const;
              }),
            );
            return new Map<string, ConfiguredExtensionObservation>(rows);
          }).pipe(Effect.provide(managerLayerFor(request)), Effect.mapError(mapFailure)),
        "mcp-server": (request: ConfiguredAgentOutcomesRequest) =>
          Effect.gen(function* () {
            const location = yield* WorkspaceLocation;
            const settings = yield* SettingsReader;
            const graph = yield* DesiredStateReader.graph;
            const entries = yield* settings.entries("mcp-server");
            const rows = yield* Effect.forEach(request.rows, (row) =>
              Effect.gen(function* () {
                const node = graph.nodes.find(
                  (node) => node.type === "mcp-server" && node.name === row.name,
                );
                if (node === undefined)
                  return [row.name, { agentOutcomes: [], nativeLocations: [] }] as const;
                const path = yield* Path.Path;
                const layout = yield* Ref.get(location.layout);
                const accepted = yield* LockfileReader.acceptedEntry("mcp-server", row.name);
                const canonicalPaths = Option.isSome(accepted)
                  ? [
                      computeExtensionPathsForLayout(
                        path.join,
                        layout,
                        extensionPathSourceFromLockEntry(accepted.value),
                        "mcps",
                        accepted.value.identity.name,
                      ).canonicalPath,
                    ]
                  : (row.paths ??
                    (layout.scope === "project"
                      ? [path.join(layout.authoredRoot("mcp-server"), row.name)]
                      : []));
                const inspection = yield* inspectDesiredMcpServer({
                  workspaceRoot: location.baseDir,
                  scope: location.scope,
                  nativeDirectoryInputs: location.nativeDirectoryInputs,
                  agentIds: request.agentIds,
                  node,
                  entry: entries[row.name],
                  canonicalPaths,
                  state: request.state,
                });
                return [
                  row.name,
                  {
                    agentOutcomes: inspection.outcomes.map((outcome) => ({
                      ...outcome,
                      nativeUnits: inspection.nativeLocations
                        .filter((unit) => unit.configuredConsumers.includes(outcome.agentId))
                        .map(nativeUnitReference),
                    })),
                    nativeLocations: inspection.nativeLocations,
                  },
                ] as const;
              }),
            );
            return new Map<string, ConfiguredExtensionObservation>(rows);
          }).pipe(
            Effect.provide(managerLayerFor(request)),
            Effect.mapError(
              (cause) =>
                new ConfiguredAgentOutcomesUnavailable({
                  category: "validation",
                  detail: "Native MCP locations could not be verified",
                  cause,
                }),
            ),
          ),
        skill: (request: ConfiguredAgentOutcomesRequest) =>
          observeConfiguredSkillLocations(request).pipe(
            Effect.provide(managerLayerFor(request)),
            Effect.mapError(
              (cause) =>
                new ConfiguredAgentOutcomesUnavailable({
                  category: "validation",
                  detail: "Native Skill locations could not be verified",
                  cause,
                }),
            ),
          ),
      },
    };
  }),
);
