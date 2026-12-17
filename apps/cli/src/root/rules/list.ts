import { listRules } from "@agentxm/workspace-features/inspection";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { command: listCommand } = makePerTypeListCommand({
  type: "rule",
  query: (agents) => listRules({ agents }),
});
