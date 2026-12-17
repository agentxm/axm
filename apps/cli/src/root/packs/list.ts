import { listPacks } from "@agentxm/workspace-features/inspection";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { command: listCommand } = makePerTypeListCommand({
  type: "pack",
  query: (agents) => listPacks({ agents }),
});
