import * as Effect from "effect/Effect";
import {
  listMcpServers,
  McpServerListQueryResultSchema,
  type McpServerListRow,
} from "@agentxm/workspace-features/inspection";
import { type ViewColumn } from "../../screen/index.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import { inventoryLifecycle, inventorySummary } from "../inventory-view.js";
import { makePerTypeListCommand } from "../shared/list-command.js";

const sharedReaders = (row: McpServerListRow) =>
  row.nativeLocations
    ?.map(
      (unit) =>
        `${unit.address.path} (${unit.configuredConsumers.join(", ") || "no configured readers"})`,
    )
    .join(", ");

const McpServerListColumns = [
  {
    header: "Local name",
    role: "name",
    priority: "required",
    value: (row: McpServerListRow) => row.localName,
  },
  { header: "Source", priority: "required", value: (row: McpServerListRow) => row.source },
  {
    header: "Management",
    priority: "required",
    value: (row: McpServerListRow) => inventoryLifecycle(row),
  },
  { header: "Version", priority: "required", value: (row: McpServerListRow) => row.version },
  {
    header: "Detected via",
    value: (row: McpServerListRow) => (row.transport === "config" ? "native config" : "inventory"),
  },
  { header: "Status", priority: "required", value: (row: McpServerListRow) => row.status },
  {
    header: "Projection",
    priority: "required",
    value: (row: McpServerListRow) => row.inspectionState ?? "not checked",
    whenUniform: (row: McpServerListRow) => `Projection ${row.inspectionState ?? "not checked"}`,
  },
  {
    header: "Shared files and configured readers",
    priority: "required",
    value: (row: McpServerListRow) => sharedReaders(row) || "none",
    whenUniform: (row: McpServerListRow) => {
      const readers = sharedReaders(row);
      return readers ? `Shared files and configured readers include ${readers}` : undefined;
    },
  },
] satisfies ReadonlyArray<ViewColumn<McpServerListRow>>;

const { handler, command } = makePerTypeListCommand({
  type: "mcp-server",
  query: (agents) =>
    Effect.map(listMcpServers({ agents }), ({ document, rows }) => ({
      document,
      rows,
    })),
  schema: McpServerListQueryResultSchema,
  columns: McpServerListColumns,
  summary: (document) =>
    inventorySummary(document, extensionTypePresentation("mcp-server").noun.singular),
});

export const handleList = handler;
export const listCommand = command;
