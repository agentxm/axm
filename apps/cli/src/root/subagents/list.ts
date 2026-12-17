import { listSubagents } from "@agentxm/workspace-features/inspection";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { command: listCommand } = makePerTypeListCommand({
  type: "subagent",
  query: (agents) => listSubagents({ agents }),
});
