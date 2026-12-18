import { makePerTypeListCommand } from "../shared/list-command.js";

export const { handler: handleList, command: listCommand } = makePerTypeListCommand("mcp-server");
