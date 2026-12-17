import { listHooks } from "@agentxm/workspace-features/inspection";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { command: listCommand } = makePerTypeListCommand({
  type: "hook",
  query: (agents) => listHooks({ agents }),
});
