import {
  listMcpServers,
  McpServerListQueryResultSchema,
} from "@agentxm/workspace-features/inspection";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { handler: handleList, command: listCommand } = makePerTypeListCommand({
  type: "mcp-server",
  query: (agents) => listMcpServers({ agents }),
  schema: McpServerListQueryResultSchema,
});
