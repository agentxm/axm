/** Explicit native inspection shared by queries and lifecycle planning. */
import { isDesiredRecordRow } from "../observed/records.js";
import * as Effect from "effect/Effect";
import type { AgentOutputStatus } from "../../operations/index.js";
import {
  projectExtensionInventory,
  type ExtensionInventory,
} from "../observed/extensions/inventory.js";
import {
  genericAgentOutputStatuses,
  resolveConfiguredExtensionObservations,
  type AgentOutputStatusProviderService,
  type AgentOutputStatusRequest,
} from "./agent-output-status-provider.js";

/**
 * Enrich inventory rows with native agent output statuses. Failed observations produce blocked outcomes
 * with unavailable evidence.
 */
export const inspectExtensionInventory = Effect.fn("WorkspaceRecords.inspectExtensionInventory")(
  function* (
    inventory: ExtensionInventory,
    provider: AgentOutputStatusProviderService,
    context: Pick<AgentOutputStatusRequest, "readers" | "scope" | "agentIds">,
  ) {
    const inventories = yield* Effect.forEach(
      [...new Set(inventory.items.map((row) => row.type))],
      (type) =>
        Effect.gen(function* () {
          const rows = inventory.items.filter((row) => row.type === type);
          const request: AgentOutputStatusRequest = {
            ...context,
            type,
            state: "current",
            rows: rows
              .filter((row) => type === "skill" || isDesiredRecordRow(row))
              .map((row) => ({
                name: row.name,
                targetState: !isDesiredRecordRow(row)
                  ? "absent"
                  : row.enabled === false
                    ? "disabled"
                    : "enabled",
                installed: row.installed,
                paths: row.paths,
                observedAgentIds: row.observedAgents,
              })),
          };
          const observed = yield* resolveConfiguredExtensionObservations(provider, request).pipe(
            Effect.result,
          );
          const observations =
            observed._tag === "Success"
              ? observed.success
              : new Map(
                  [...genericAgentOutputStatuses(request)].map(([name, outcomes]) => [
                    name,
                    {
                      agentOutputStatuses: outcomes.map((outcome): AgentOutputStatus => ({
                        ...outcome,
                        outcome: "blocked",
                        reasonCode: "native-observation-unavailable",
                        reason: "Native locations could not be verified.",
                      })),
                      nativeLocations: [],
                    },
                  ]),
                );
          const projected = projectExtensionInventory(rows, {
            outcomes: (row) =>
              isDesiredRecordRow(row)
                ? (observations.get(row.name)?.agentOutputStatuses ?? [])
                : [],
            nativeLocations: (row) =>
              provider.byExtensionType[type] === undefined
                ? undefined
                : observations?.get(row.name)?.nativeLocations,
          });
          return {
            ...projected,
            items: projected.items.map((row) => ({
              ...row,
              inspectionDiagnostics:
                observed._tag === "Failure"
                  ? [observed.failure.detail]
                  : provider.byExtensionType[type] === undefined && type !== "pack"
                    ? ["Native observation provider is unavailable."]
                    : [],
              inspectionState:
                type === "pack"
                  ? ("not-applicable" as const)
                  : row.installed === null ||
                      provider.byExtensionType[type] === undefined ||
                      observed._tag === "Failure" ||
                      observations.get(row.name) === undefined ||
                      row.agentOutputStatuses.some(
                        (outcome) => outcome.reasonCode === "native-observation-unavailable",
                      )
                    ? ("partial" as const)
                    : ("complete" as const),
            })),
          };
        }),
    );
    return {
      items: inventories.flatMap((result) => result.items),
      ...(inventory.observationDiagnostics === undefined
        ? {}
        : { observationDiagnostics: inventory.observationDiagnostics }),
    };
  },
);
