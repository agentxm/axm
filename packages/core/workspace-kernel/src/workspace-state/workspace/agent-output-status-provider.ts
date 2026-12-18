import type { ManagedOutputRowChange } from "../desired/lockfile/projections.js";
import type { WorkspaceReadViewReaders } from "./read-contracts.js";
export type { WorkspaceReadViewReaders } from "./read-contracts.js";
/**
 * Agent output status provider port.
 *
 * Current native observations refine the generic lifecycle derivation. Missing
 * evidence for an enabled target fails closed; disabled/absent targets retain
 * their generic lifecycle result. Proposed changes belong to the prepared plan.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Context from "effect/Context";
import type * as Option from "effect/Option";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import type { AgentOutputStatus, ErrorCode } from "../../operations/index.js";
import type { NativeLocationOutcome } from "../../locations/index.js";
import type { DesiredExtensionNode, DesiredStateGraph } from "./desired-state-graph.js";
import type { AcceptedCanonicalObservation } from "./accepted-canonical-ref.js";
import type { CanonicalObservation, CapturedManifest } from "./canonical-observation.js";
import type { LockEntry } from "./lock-entry.js";
import type { WorkspaceLayout } from "./layout.js";
import type { WorkspaceReadPhase } from "./read-phase.js";
import { deriveAgentOutputStatuses } from "../../agent-adapters/index.js";

/**
 * A provider could not produce its outcomes. The implementation owns the
 * category and wording at construction; consumers transport the failure into
 * their own reporting envelope without re-rendering it.
 */
export class AgentOutputStatusUnavailable extends Data.TaggedError("AgentOutputStatusUnavailable")<{
  readonly category: ErrorCode;
  readonly detail: string;
  readonly suggestions?: ReadonlyArray<SuggestedAction>;
  readonly cause?: unknown;
}> {}

export interface ConfiguredExtensionObservation {
  /** Current shared files whose generation would change solely with membership. */
  readonly retainedRows?: ReadonlyArray<ManagedOutputRowChange>;
  readonly agentOutputStatuses: ReadonlyArray<AgentOutputStatus>;
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
}

type ConfiguredExtensionObservationsForRequest = (
  request: AgentOutputStatusRequest,
) => Effect.Effect<
  ReadonlyMap<string, ConfiguredExtensionObservation>,
  AgentOutputStatusUnavailable
>;

export interface AgentOutputStatusProviderService {
  readonly byExtensionType: Partial<
    Record<ExtensionType, ConfiguredExtensionObservationsForRequest>
  >;
}

export class AgentOutputStatusProvider extends Context.Service<
  AgentOutputStatusProvider,
  AgentOutputStatusProviderService
>()(
  "@agentxm/workspace-kernel/workspace-state/workspace/agent-output-status-provider/AgentOutputStatusProvider",
) {}

export interface AgentOutputStatusRequest {
  /** Complete prepared graph when observing a closure before independent closures settle. */
  readonly desiredGraph?: DesiredStateGraph;
  /** Stable phase readers, supplied before the native observer composes its owners. */
  readonly readers?: WorkspaceReadViewReaders;
  readonly type: ExtensionType;
  readonly state: "current";
  readonly scope: WorkspaceScope;
  readonly agentIds: ReadonlyArray<string>;
  readonly rows: ReadonlyArray<{
    readonly name: string;
    readonly targetState: "enabled" | "disabled" | "absent";
    readonly installed: boolean | null;
    readonly paths?: ReadonlyArray<string>;
    readonly observedAgentIds?: ReadonlyArray<string>;
    /**
     * The accepted package the caller already observed as usable for this row
     * with the same `readers`, inside the same read phase. A native observer
     * derives the row's accepted ref from it when it finds the same desired
     * node and accepted row, instead of observing the package again.
     */
    readonly acceptedCanonical?: AcceptedCanonicalObservation;
    /**
     * The canonical observation the caller made of this row's desired node,
     * against `accepted` and `layout`, through the observation port of
     * `phase`. A contributor selection in that still active phase takes it
     * for the identical node, row and layout instead of observing again.
     */
    readonly canonicalObservation?: {
      readonly phase: WorkspaceReadPhase;
      readonly desired: DesiredExtensionNode;
      readonly accepted: LockEntry | undefined;
      readonly layout: WorkspaceLayout;
      readonly observation: CanonicalObservation;
      readonly manifest: Option.Option<CapturedManifest>;
    };
  }>;
}

/** Generic outcomes for all rows in one requested extension family. */
export const genericAgentOutputStatuses = (
  request: AgentOutputStatusRequest,
): ReadonlyMap<string, ReadonlyArray<AgentOutputStatus>> =>
  new Map(
    request.rows.map(
      (row) =>
        [
          row.name,
          deriveAgentOutputStatuses({
            type: request.type,
            name: row.name,
            agentIds: request.agentIds,
            scope: request.scope,
            state: request.state,
            targetState: row.targetState,
            installed: row.installed,
            ...(row.observedAgentIds === undefined
              ? {}
              : { observedAgentIds: row.observedAgentIds }),
          }),
        ] as const,
    ),
  );

/** Resolve a type's rows with at most one manager read. Provider failures stay typed. */
export const resolveConfiguredExtensionObservations = (
  provider: AgentOutputStatusProviderService,
  request: AgentOutputStatusRequest,
): Effect.Effect<
  ReadonlyMap<string, ConfiguredExtensionObservation>,
  AgentOutputStatusUnavailable
> =>
  Effect.gen(function* () {
    if (request.rows.length === 0) return new Map<string, ConfiguredExtensionObservation>();
    const generic = new Map<string, ConfiguredExtensionObservation>(
      [...genericAgentOutputStatuses(request)].map(
        ([name, agentOutputStatuses]) =>
          [
            name,
            { agentOutputStatuses, nativeLocations: [] } satisfies ConfiguredExtensionObservation,
          ] as const,
      ),
    );
    const native = provider.byExtensionType[request.type];
    if (native !== undefined) {
      const observed = yield* native(request);
      for (const row of request.rows) {
        const facts = observed.get(row.name);
        if (facts === undefined && row.targetState === "enabled") {
          const baseline = generic.get(row.name);
          if (baseline !== undefined)
            generic.set(row.name, {
              nativeLocations: [],
              agentOutputStatuses: baseline.agentOutputStatuses.map((outcome) => ({
                ...outcome,
                outcome: "blocked",
                reasonCode: "native-observation-unavailable",
                reason: "The native observer returned no evidence for this extension.",
              })),
            });
        }
        if (facts !== undefined)
          generic.set(row.name, {
            ...facts,
            agentOutputStatuses:
              row.targetState === "enabled"
                ? facts.agentOutputStatuses
                : (generic.get(row.name)?.agentOutputStatuses ?? []),
          });
      }
      return generic;
    }
    if (request.type !== "pack") {
      for (const [name, baseline] of generic)
        generic.set(name, {
          ...baseline,
          agentOutputStatuses: baseline.agentOutputStatuses.map((outcome) =>
            outcome.outcome === "current" || outcome.outcome === "projected"
              ? {
                  ...outcome,
                  outcome: "blocked",
                  reasonCode: "native-observation-unavailable",
                  reason: "No native observer is available to verify this extension.",
                }
              : outcome,
          ),
        });
    }
    return generic;
  });
