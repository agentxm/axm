import * as Effect from "effect/Effect";
import {
  listMcpServers,
  McpServerListQueryResultSchema,
  type McpServerListRow,
} from "@agentxm/workspace-features/inspection";
import { type ViewColumn } from "../../screen/index.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import { agentOutcomesColumn, inventoryLifecycle, inventorySummary } from "../inventory-view.js";
import { makePerTypeListCommand } from "../shared/list-command.js";

const McpServerListColumns = [
  {
    header: "Local name",
    role: "name",
    priority: "required",
    value: (row: McpServerListRow) => row.localName,
  },
  { header: "Source", value: (row: McpServerListRow) => row.source },
  {
    header: "Management",
    priority: "required",
    value: (row: McpServerListRow) => inventoryLifecycle(row),
  },
  { header: "Version", priority: "required", value: (row: McpServerListRow) => row.version },
  { header: "Transport", value: (row: McpServerListRow) => row.transport },
  { header: "Status", priority: "required", value: (row: McpServerListRow) => row.status },
  agentOutcomesColumn,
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
