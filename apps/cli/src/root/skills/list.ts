import { listSkills } from "@agentxm/workspace-features/inspection";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { handler: handleList, command: listCommand } = makePerTypeListCommand({
  type: "skill",
  query: (agents) => listSkills({ agents }),
});
