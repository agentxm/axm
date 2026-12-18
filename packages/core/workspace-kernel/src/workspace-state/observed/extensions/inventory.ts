import {
  NativeLocationOutcomeSchema,
  nativeUnitReference,
  NativeUnitReferenceSchema,
  type NativeLocationOutcome,
} from "../../../locations/index.js";
import * as Schema from "effect/Schema";
import {
  ConfiguredAgentOutcomeSchema,
  type ConfiguredAgentOutcome,
} from "../../../operations/index.js";
import { WorkspaceRecordRowSchema, type WorkspaceRecordRow } from "../records.js";
export { ExtensionInventoryLifecycleSchema } from "../records.js";

export const ExtensionInventoryRowSchema = Schema.Struct({
  ...WorkspaceRecordRowSchema.fields,
  agentOutcomes: Schema.Array(ConfiguredAgentOutcomeSchema),
  inspectionDiagnostics: Schema.optionalKey(Schema.Array(Schema.String)),
  inspectionState: Schema.optionalKey(Schema.Literals(["complete", "partial", "not-applicable"])),
  nativeLocations: Schema.optionalKey(Schema.Array(NativeLocationOutcomeSchema)),
  duplicateDiscoveries: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        agentId: Schema.String,
        nativeUnits: Schema.Array(NativeUnitReferenceSchema),
      }),
    ),
  ),
});

export type ExtensionInventoryRow = typeof ExtensionInventoryRowSchema.Type;

/** The collection can be narrowed freely. Only its final projection has totals. */
export const ExtensionInventorySchema = Schema.Struct({
  items: Schema.Array(ExtensionInventoryRowSchema),
  observationDiagnostics: WorkspaceRecordRowSchema.fields.observationDiagnostics,
});

export type ExtensionInventory = typeof ExtensionInventorySchema.Type;

/** Subject selection precedes deeper native inspection. */
export const matchesInventoryAgents = (
  row: WorkspaceRecordRow,
  agents: ReadonlyArray<string> = [],
): boolean =>
  agents.length === 0 ||
  agents.some(
    (agent) => row.observedAgents.includes(agent) || row.configuredAgents.includes(agent),
  );

export const projectExtensionInventory = (
  rows: ReadonlyArray<WorkspaceRecordRow>,
  overlay: {
    readonly outcomes: (row: WorkspaceRecordRow) => ReadonlyArray<ConfiguredAgentOutcome>;
    readonly nativeLocations?: (
      row: WorkspaceRecordRow,
    ) => ReadonlyArray<NativeLocationOutcome> | undefined;
    readonly agents?: ReadonlyArray<string>;
  },
): ExtensionInventory => {
  return {
    items: rows
      .filter((row) => matchesInventoryAgents(row, overlay.agents))
      .map((row) => {
        const nativeLocations = overlay.nativeLocations?.(row);
        const consumers = [
          ...new Set(nativeLocations?.flatMap((unit) => unit.configuredConsumers) ?? []),
        ];
        return {
          ...row,
          agentOutcomes: overlay.outcomes(row),
          ...(nativeLocations === undefined
            ? {}
            : {
                nativeLocations,
                duplicateDiscoveries: consumers.flatMap((agentId) => {
                  const units = nativeLocations.filter(
                    (unit) =>
                      unit.ownership !== "absent" && unit.configuredConsumers.includes(agentId),
                  );
                  return units.length < 2
                    ? []
                    : [{ agentId, nativeUnits: units.map(nativeUnitReference) }];
                }),
              }),
        };
      }),
  };
};
