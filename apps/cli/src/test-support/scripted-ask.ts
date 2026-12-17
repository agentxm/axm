import {
  isConfigurableAgentId,
  type ConfigurableAgentId,
} from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";

/** An empty project with no detected executables offers the registry in its default order. */
export const agentKeys = (id: ConfigurableAgentId, scope?: "project" | "user") => {
  const index = Object.keys(AGENT_DESCRIPTORS)
    .filter(isConfigurableAgentId)
    .filter((key) => {
      const skills = AGENT_DESCRIPTORS[key].skills;
      return !scope || (skills?.writerSupported && skills.scopes.includes(scope));
    })
    .indexOf(id);
  if (index < 0) throw new Error(`Missing test agent: ${id}`);
  // Effect puts Select All and Inverse Selection before the agent choices.
  return [...Array.from({ length: 2 + index }, () => "down"), "space", "enter"];
};
