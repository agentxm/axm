/**
 * What one extension type's inventory means.
 *
 * Each per-type list joins the physical inventory with the workspace's
 * configured entries and accepted resolutions and decides the facts a row
 * reports: which source a row came from, whether it is locked, what version is
 * accepted, and which owner a pack's locator names. The application renders
 * those facts; it does not derive them.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";

import {
  parseExtensionFqnParts,
  parseSourceQualifiedRegistrySourcePatternParts,
} from "@agentxm/extension-model/unstable/extensions";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { type McpInspectionError } from "@agentxm/workspace-kernel/projection";
import {
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  WorkspaceRecords,
  type WorkspaceOperations,
  workspaceQuery,
  type ExtensionInventory,
  type ExtensionInventoryRow,
  type WorkspaceStateReadFailure,
} from "@agentxm/workspace-kernel/workspace-state";

import { buildInventoryDocument, type ExtensionInventoryDocument } from "../inventory-document.js";
import {
  mcpServerListDocument,
  mcpServerListRows,
  type McpServerListRow,
  type McpServerListQueryResult,
} from "./mcp-servers.js";
import type { TypeListRow } from "./type-list-row.js";

/**
 * Limit an inventory to entries configured for or observed by any selected agent.
 * An omitted or empty filter includes every agent. All list queries report workspace
 * read failures in the Effect error channel.
 *
 * @example
 * ```ts
 * import { listSkills, listRules } from "@agentxm/workspace-features/inspection"
 * const request = { agents: ["claude-code"] }
 * const skills = listSkills(request)
 * const rules = listRules(request)
 * ```
 */
export interface TypeListRequest {
  readonly agents?: ReadonlyArray<string> | undefined;
}

export interface SkillListRow extends TypeListRow {
  /** The accepted source kind, or `detected` when nothing is locked. */
  readonly sourceType: string;
}

export interface SourcedListRow extends TypeListRow {
  readonly source: string;
  readonly locked: boolean;
}

export interface PackListRow extends TypeListRow {
  readonly owner: string;
  readonly version: string;
  readonly source: string;
}

export interface TypeListResult<Row, Document = ExtensionInventoryDocument> {
  readonly document: Document;
  /** The inventory document, with each row carrying the derived facts. */
  readonly inventory: ExtensionInventory;
  readonly rows: ReadonlyArray<Row>;
}

const withListDocument = Effect.fnUntraced(function* <Row>(result: {
  readonly inventory: ExtensionInventory;
  readonly rows: ReadonlyArray<Row>;
}) {
  return { ...result, document: yield* buildInventoryDocument(result.inventory) };
});

type InventoryRowAugmentation = Partial<
  Pick<
    ExtensionInventoryRow,
    | "source"
    | "version"
    | "owner"
    | "nativeLocations"
    | "transport"
    | "status"
    | "locked"
    | "sourceType"
    | "agentOutcomes"
  >
>;

const augment = (
  inventory: ExtensionInventory,
  augmentation: (row: ExtensionInventoryRow) => InventoryRowAugmentation,
): ExtensionInventory => ({
  ...inventory,
  items: inventory.items.map((row) => ({ ...row, ...augmentation(row) })),
});

const baseRow = (row: ExtensionInventoryRow): TypeListRow => ({
  name: row.name,
  installed: row.installed,
  ...(row.inspectionState === undefined ? {} : { inspectionState: row.inspectionState }),
  lifecycle: row.classification.lifecycle,
  enabled: row.enabled,
  agents: row.agents,
  configuredAgents: row.configuredAgents ?? [],
  observedAgents: row.observedAgents ?? [],
  agentOutcomes: row.agentOutcomes,
  ...(row.nativeLocations === undefined
    ? {}
    : { nativeLocations: row.nativeLocations, duplicateDiscoveries: row.duplicateDiscoveries }),
});

const inventoryFor = (type: InstallableExtensionType, agents: ReadonlyArray<string>) =>
  Effect.flatMap(WorkspaceRecords, (records) =>
    records.getExtensionInventory(type, agents.length === 0 ? {} : { agents }),
  );

/** Skills: the accepted source kind is the row's type; unlocked skills are detected. */
export const listSkills = Effect.fn("Inspection.listSkills")(function* (request: TypeListRequest) {
  const lockfile = yield* LockfileReader;
  const inventory = yield* inventoryFor("skill", request.agents ?? []);
  const locked = yield* lockfile.entries("skill");
  const rows = inventory.items.map((row): SkillListRow => ({
    ...baseRow(row),
    sourceType: locked[row.name]?.source.type ?? "detected",
  }));
  return yield* withListDocument({
    inventory: augment(inventory, (row) => ({
      sourceType: locked[row.name]?.source.type ?? "detected",
    })),
    rows,
  });
}, workspaceQuery);

/** Subagents: an empty agent list means every configured agent receives it. */
export const listSubagents = Effect.fn("Inspection.listSubagents")(function* (
  request: TypeListRequest,
) {
  const inventory = yield* inventoryFor("subagent", request.agents ?? []);
  return yield* withListDocument({ inventory, rows: inventory.items.map(baseRow) });
}, workspaceQuery);

const sourcedRows = (
  inventory: ExtensionInventory,
  configured: Readonly<Record<string, { readonly source?: string | undefined } | undefined>>,
  locked: Readonly<Record<string, unknown>>,
) => {
  const rows = inventory.items.map((row): SourcedListRow => ({
    ...baseRow(row),
    source: configured[row.name]?.source ?? row.origins.join(", "),
    locked: locked[row.name] !== undefined,
  }));
  const byName = new Map(rows.map((row) => [row.name, row]));
  return {
    inventory: augment(inventory, (row) => {
      const derived = byName.get(row.name);
      return {
        source: derived?.source ?? row.origins.join(", "),
        locked: derived?.locked ?? false,
      };
    }),
    rows,
  };
};

/** Join configured rule sources to their lock status and local inventory. */
export const listRules = Effect.fn("Inspection.listRules")(function* (request: TypeListRequest) {
  const settings = yield* SettingsReader;
  const lockfile = yield* LockfileReader;
  const inventory = yield* inventoryFor("rule", request.agents ?? []);
  const configured = yield* settings.entries("rule");
  const locked = yield* lockfile.entries("rule");
  return yield* withListDocument(sourcedRows(inventory, configured, locked));
}, workspaceQuery);

/** Hooks consume the resolved per-agent outcomes carried by inventory rows. */
export const listHooks = Effect.fn("Inspection.listHooks")(function* (request: TypeListRequest) {
  const settings = yield* SettingsReader;
  const lockfile = yield* LockfileReader;
  const inventory = yield* inventoryFor("hook", request.agents ?? []);
  const configured = yield* settings.entries("hook");
  const locked = yield* lockfile.entries("hook");
  return yield* withListDocument(sourcedRows(inventory, configured, locked));
}, workspaceQuery);

/**
 * Packs: the owner comes from the accepted entry, then the source-qualified
 * registry locator, then the fully qualified name a workspace locator carries.
 */
export const listPacks = Effect.fn("Inspection.listPacks")(function* (request: TypeListRequest) {
  const settings = yield* SettingsReader;
  const lockfile = yield* LockfileReader;
  const inventory = yield* inventoryFor("pack", request.agents ?? []);
  const configured = yield* settings.entries("pack");
  const packs = yield* lockfile.entries("pack");
  const rows = inventory.items.map((row): PackListRow => {
    const entry = packs[row.name];
    const configuredSource = configured[row.name]?.source ?? row.source ?? row.origins.join(", ");
    const registrySource = parseSourceQualifiedRegistrySourcePatternParts(configuredSource);
    const workspaceSource = parseExtensionFqnParts(
      configuredSource.replace(/^workspace:/u, "").replace(/@[^@/]+$/u, ""),
    );
    return {
      ...baseRow(row),
      owner: entry?.identity.owner ?? registrySource?.owner ?? workspaceSource?.owner ?? "n/a",
      version: entry?.manifestVersion ?? "n/a",
      source: configuredSource.startsWith("workspace:") ? "workspace" : configuredSource,
    };
  });
  const byName = new Map(rows.map((row) => [row.name, row]));
  return yield* withListDocument({
    inventory: augment(inventory, (row) => {
      const derived = byName.get(row.name);
      return {
        owner: derived?.owner ?? "n/a",
        version: derived?.version ?? "n/a",
        source: derived?.source ?? row.origins.join(", "),
      };
    }),
    rows,
  });
}, workspaceQuery);

// The MCP inventory is the one per-type list that reads native agent
// configuration, so its failures include the projection family. Naming that
// family here keeps the published signature referring to the package this one
// depends on rather than expanding into the vocabulary it aggregates.
/** Report inventory observations without performing a native projection comparison. */
export const listMcpServers: (
  request: TypeListRequest,
) => Effect.Effect<
  TypeListResult<McpServerListRow, McpServerListQueryResult>,
  WorkspaceStateReadFailure | McpInspectionError,
  | WorkspaceOperations
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceRecords
  | LockfileReader
  | SettingsReader
  | DesiredStateReader
  | WorkspaceLocation
> = Effect.fn("Inspection.listMcpServers")(function* (request: TypeListRequest) {
  const settings = yield* SettingsReader;
  const lockfile = yield* LockfileReader;

  const inventory = augment(yield* inventoryFor("mcp-server", request.agents ?? []), (row) =>
    row.sharedMcpLocations?.length && row.nativeLocations === undefined
      ? { nativeLocations: row.sharedMcpLocations }
      : {},
  );
  const configured = yield* settings.entries("mcp-server");
  const graph = yield* DesiredStateReader.graph;
  const rows = yield* Effect.forEach(
    inventory.items,
    (row) =>
      Effect.gen(function* () {
        const locked = yield* lockfile.acceptedEntry("mcp-server", row.name);
        const configuredEntry = configured[row.name];
        const desiredNode = graph.nodes.find(
          (node) => node.type === "mcp-server" && node.name === row.name,
        );
        return mcpServerListRows({
          row: baseRow(row),
          origins: row.origins,
          configuredEntry,
          desiredNode,
          locked,
        });
      }),
    { concurrency: 16 },
  );
  const byName = new Map(rows.map((row) => [row.name, row]));
  const augmented = augment(inventory, (row) => {
    const derived = byName.get(row.name);
    return {
      version: derived?.version ?? "n/a",
      transport: derived?.transport ?? "auto",
      status: derived?.status ?? "n/a",
      agentOutcomes: derived?.agentOutcomes ?? row.agentOutcomes,
    };
  });
  const document = yield* buildInventoryDocument(augmented);
  return { inventory: augmented, rows, document: mcpServerListDocument({ document, rows }) };
}, workspaceQuery);

export type { McpServerListRow };
