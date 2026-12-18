/** Lifecycle record rows: their schema, lifecycle predicates, and aggregation. */

import * as Schema from "effect/Schema";
import {
  NativeLocationOutcomeSchema,
  combineNativeLocationOutcomes,
} from "../../locations/index.js";
import type * as Record from "effect/Record";
import { ExtensionTypeSchema } from "@agentxm/extension-model/unstable/extensions/common";

/**
 * How desired state explains one detected extension: direct configuration,
 * Pack reachability, an unreachable installed package, undeclared authored
 * content, or native agent content outside AXM ownership.
 */
export const ExtensionInventoryLifecycleSchema = Schema.Literals([
  "configured",
  "implicit",
  "leftover",
  "undeclared",
  "unmanaged",
]);
type ExtensionInventoryLifecycle = typeof ExtensionInventoryLifecycleSchema.Type;
export const WorkspaceRecordRowSchema = Schema.Struct({
  scope: Schema.Literals(["project", "user"]),
  type: ExtensionTypeSchema,
  name: Schema.String,
  management: ExtensionInventoryLifecycleSchema,
  enabled: Schema.NullOr(Schema.Boolean),
  installed: Schema.NullOr(Schema.Boolean),
  configuredAgents: Schema.Array(Schema.String),
  observedAgents: Schema.Array(Schema.String),
  sharedMcpLocations: Schema.optionalKey(Schema.Array(NativeLocationOutcomeSchema)),
  observationDiagnostics: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        message: Schema.String,
        path: Schema.optionalKey(Schema.String),
        code: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
  origins: Schema.Array(Schema.String),
  paths: Schema.Array(Schema.String),
  source: Schema.optionalKey(Schema.String),
});

export type WorkspaceRecordRow = typeof WorkspaceRecordRowSchema.Type;
export type ConfiguredRecordRow = WorkspaceRecordRow & {
  readonly management: "configured";
  readonly enabled: boolean;
};
type DesiredRecordRow = WorkspaceRecordRow & {
  readonly management: "configured" | "implicit";
};

export const isDesiredRecordRow = (row: WorkspaceRecordRow): row is DesiredRecordRow =>
  row.management === "configured" || row.management === "implicit";

const isConfiguredRecordRow = (row: WorkspaceRecordRow): row is ConfiguredRecordRow =>
  row.management === "configured" && typeof row.enabled === "boolean";

const recordRowsByName = <R extends { readonly name: string }>(
  rows: ReadonlyArray<R>,
): Record.ReadonlyRecord<string, R> => {
  const result: globalThis.Record<string, R> = {};
  for (const row of rows) result[row.name] = row;
  return result;
};
/** Index explicitly configured inventory rows by name. Supply rows for one extension type. */
export const configuredRowsByName = (rows: ReadonlyArray<WorkspaceRecordRow>) =>
  recordRowsByName(rows.filter(isConfiguredRecordRow));
/** Index direct and Pack-reachable declarations by name within one extension type. */
export const desiredRowsByName = (rows: ReadonlyArray<WorkspaceRecordRow>) =>
  recordRowsByName(rows.filter(isDesiredRecordRow));

const priority: Readonly<globalThis.Record<ExtensionInventoryLifecycle, number>> = {
  configured: 0,
  implicit: 1,
  leftover: 2,
  undeclared: 3,
  unmanaged: 4,
};
const sorted = (values: ReadonlySet<string>): ReadonlyArray<string> =>
  Array.from(values).sort((left, right) => left.localeCompare(right));

/** Combine observations of the same extension, keeping the strongest lifecycle claim. */
export const aggregateWorkspaceRecords = (
  candidates: ReadonlyArray<WorkspaceRecordRow>,
): ReadonlyArray<WorkspaceRecordRow> => {
  const byKey = new Map<string, Array<WorkspaceRecordRow>>();
  for (const row of candidates) {
    const key = JSON.stringify([row.scope, row.type, row.name]);
    const group = byKey.get(key);
    if (group === undefined) byKey.set(key, [row]);
    else group.push(row);
  }

  return Array.from(byKey.values(), (group) => {
    // Management priority chooses the declaration. Every occurrence contributes
    // evidence even if a different declaration won, including singleton groups.
    const owner = group.reduce((best, row) =>
      priority[row.management] < priority[best.management] ? row : best,
    );
    const distinct = (field: "observedAgents" | "configuredAgents" | "origins" | "paths") =>
      sorted(new Set(group.flatMap((row) => row[field])));
    const shared = group.flatMap((row) => row.sharedMcpLocations ?? []);
    return {
      ...owner,
      installed: group.some((row) => row.installed === true)
        ? true
        : group.some((row) => row.installed === null)
          ? null
          : false,
      observedAgents: distinct("observedAgents"),
      configuredAgents: distinct("configuredAgents"),
      origins: distinct("origins"),
      paths: distinct("paths"),
      ...(shared.length === 0 ? {} : { sharedMcpLocations: combineNativeLocationOutcomes(shared) }),
    };
  }).sort(
    (left, right) =>
      left.name.localeCompare(right.name) ||
      left.type.localeCompare(right.type) ||
      left.scope.localeCompare(right.scope),
  );
};
