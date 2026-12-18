/**
 * Whether the observed native output for one desired node is already current.
 *
 * Currency is judged from the workspace inventory plus the projection facts
 * for the node's per-agent unit: the decoded native MCP entries for an MCP
 * server, the effective Skill directory for a Skill, the rendered profile
 * observation for a Subagent. Aggregate units (rules, hooks, Knowledge) are
 * judged by reading their unit back, so canonical presence alone decides them
 * here.
 *
 * The subagent observation arrives as an input, not a manager: projection
 * never reaches back into the capability that materializes a unit.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  WorkspaceLocation,
  observedInstallation,
  type InstallationPresenceUnknown,
  type WorkspaceLocationService,
  type DesiredExtensionNode,
  type McpServerEntry,
  type ExtensionInventory,
} from "../workspace-state/index.js";
import {
  NativeWriteRefused,
  McpSharedTargetConflict,
  type CodingAgentFailure,
} from "../agent-adapters/index.js";
import type { McpInspectionError } from "./mcps/errors.js";
import {
  CodingAgentRepository,
  type CodingAgentRepositoryService,
} from "./agents/coding-agent-repository.js";
import type { NativeLocationOutcome } from "../locations/index.js";
import type { AgentOutputStatus, JobStepArtifactTarget } from "../operations/index.js";
import { observeConfiguredSkillLocations } from "./skill-location-observation.js";
import { inspectDesiredMcpServer } from "./mcps/inspection.js";
import type {
  ProjectionParticipantRequirements,
  SubagentProjectionObserver,
} from "./participants.js";

/** Everything judging currency for one node may fail with. */
type MaterializationCurrencyFailure<E> =
  E | InstallationPresenceUnknown | McpInspectionError | CodingAgentFailure;

export interface ObservedMaterializationCurrencyArgs<E> {
  readonly location: WorkspaceLocationService;
  /** Inventory observed once for this planning phase. */
  readonly inventory: ExtensionInventory;
  readonly node: DesiredExtensionNode;
  /** The settings entry under an MCP node's name, when the workspace configures one. */
  readonly mcpServerEntry?: McpServerEntry | undefined;
  /** An alias and its package need not have the same name. Use the root judged by this plan. */
  readonly mcpServerRoot?: string | undefined;
  readonly configuredAgentIds: ReadonlyArray<string>;
  readonly agents: CodingAgentRepositoryService;
  /** The owner's readback for one rendered subagent profile. */
  readonly subagents: SubagentProjectionObserver<E>;
  readonly resolvedRef: ExtensionRef;
  /** Known source bytes for a first-acquisition preview; never an ownership claim. */
  readonly subagentSourceRoot?: string;
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
}

/**
 * The inventory item that stands for the node's canonical presence: an
 * installed item under the node's local name. Only definite absence supports
 * rematerialization. Unreadable presence stops the operation.
 */
export const installedInventoryItem = (
  inventory: ExtensionInventory,
  node: Pick<DesiredExtensionNode, "type" | "name">,
) =>
  observedInstallation(
    node.type,
    node.name,
    inventory.items.find((item) => item.name === node.name && item.type === node.type),
  );

type MaterializationObservation<E> = Effect.Effect<
  {
    readonly current: boolean;
    readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
    readonly agentOutputStatuses?: ReadonlyArray<AgentOutputStatus>;
    /** Planned whole-file writes, with how each replaced file compares with AXM's last write. */
    readonly targets?: ReadonlyArray<JobStepArtifactTarget>;
  },
  MaterializationCurrencyFailure<E>,
  ProjectionParticipantRequirements
>;

/**
 * Compare observed installations and native projections with desired state, preserving the
 * supplied observer's failures.
 */
export const observeMaterializationCurrency = <E>({
  location,
  inventory,
  node,
  mcpServerEntry,
  mcpServerRoot,
  configuredAgentIds: configuredAgents,
  agents: agentRepo,
  subagents: observeSubagent,
  resolvedRef,
  subagentSourceRoot,
  fs,
  path,
}: ObservedMaterializationCurrencyArgs<E>): MaterializationObservation<E> =>
  Effect.gen(function* () {
    if (node.type === "mcp-server") {
      if (mcpServerRoot === undefined) return { current: false, nativeLocations: [] };
      // Disabled connections retain canonical content. The materialize planner
      // separately reconciles their exact native targets without needing a source.
      if (!node.enabled) return { current: true, nativeLocations: [] };
      // Every MCP connection, however it entered desired state, is judged
      // by the decoded native entries against the plan the writer renders.
      return yield* inspectDesiredMcpServer({
        nativeDirectoryInputs: location.nativeDirectoryInputs,
        workspaceRoot: location.baseDir,
        scope: location.scope,
        agentIds: configuredAgents,
        node,
        entry: mcpServerEntry,
        canonicalPaths: [mcpServerRoot],
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.provideService(Path.Path, path),
        // A shared-target conflict has no write that could resolve it, so
        // it is a planning fact, not a stale projection to rematerialize.
        Effect.flatMap(({ current, conflict, nativeLocations }) =>
          Option.match(conflict, {
            onNone: () => Effect.succeed({ current, nativeLocations }),
            onSome: (reason) => Effect.fail(new McpSharedTargetConflict({ reason })),
          }),
        ),
      );
    }
    const observed = yield* installedInventoryItem(inventory, node);
    if (observed === undefined) {
      if (resolvedRef.type !== "subagent" || subagentSourceRoot === undefined)
        return { current: false, nativeLocations: [] };
      return yield* observeSubagent
        .projectionObservation(resolvedRef, {
          sourceRoot: subagentSourceRoot,
          configuredAgents,
        })
        .pipe(
          Effect.map((observation) => ({
            current: false,
            ...(observation.agentOutputStatuses === undefined
              ? {}
              : { agentOutputStatuses: observation.agentOutputStatuses }),
            ...(observation.targets === undefined ? {} : { targets: observation.targets }),
            nativeLocations: (observation.nativeLocations ?? []).map(
              (unit): NativeLocationOutcome => {
                const { proof: _proof, ...facts } = unit;
                return {
                  ...facts,
                  ownership: unit.ownership === "absent" ? "absent" : "unverified",
                  state: unit.ownership === "absent" ? "created" : "blocked",
                  ...(unit.ownership === "absent"
                    ? {}
                    : {
                        reason:
                          "An existing native entry requires accepted ownership verification before first acquisition.",
                      }),
                };
              },
            ),
          })),
        );
    }
    if (node.type !== "skill" && node.type !== "subagent") {
      // Rule, hook, and knowledge outputs are aggregate units whose
      // currency is judged by reading the unit back (collectInstructionStep,
      // collectHooksStep, collectKnowledgeStep). Canonical presence decides
      // only whether this node needs canonical rematerialization.
      return { current: true, nativeLocations: [] };
    }
    if (configuredAgents.length === 0 && node.type !== "skill")
      return { current: true, nativeLocations: [] };
    if (node.type === "subagent") {
      return resolvedRef.type === "subagent"
        ? yield* observeSubagent
            .projectionObservation(resolvedRef, {
              configuredAgents,
              ...(subagentSourceRoot === undefined ? {} : { sourceRoot: subagentSourceRoot }),
            })
            .pipe(
              Effect.map(({ current, nativeLocations, agentOutputStatuses, targets }) => ({
                current,
                ...(agentOutputStatuses === undefined ? {} : { agentOutputStatuses }),
                ...(targets === undefined ? {} : { targets }),
                nativeLocations: nativeLocations ?? [],
              })),
            )
        : { current: false, nativeLocations: [] };
    }
    return yield* observeConfiguredSkillLocations({
      type: "skill",
      scope: location.scope,
      agentIds: configuredAgents,
      state: "current",
      rows: [
        {
          name: node.name,
          installed: true,
          targetState: node.enabled ? "enabled" : "disabled",
          paths: observed.paths,
        },
      ],
    }).pipe(
      Effect.mapError((cause) => new NativeWriteRefused({ path: location.baseDir, cause })),
      Effect.provideService(WorkspaceLocation, location),
      Effect.provideService(CodingAgentRepository, agentRepo),
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
      Effect.map((observations) => {
        const observation = observations.get(node.name);
        const nativeLocations = observation?.nativeLocations ?? [];
        return {
          current:
            nativeLocations.length > 0 &&
            nativeLocations
              .filter(
                (unit) => unit.policyReasons.length > 0 || unit.configuredConsumers.length > 0,
              )
              .every((unit) => unit.ownership === "owned" && unit.state === "unchanged"),
          nativeLocations,
        };
      }),
    );
  });
