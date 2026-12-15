/**
 * Refusal messages for user-scope resolves.
 *
 * Adapters can resolve native paths independently of setup. A missing
 * user-scope declaration leaves the agent's native support unknown.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";

/** Extension types AXM resolves per scope. */
export type UserScopedExtension = "subagents";

const declaresUserScope = (agentId: ConfigurableAgentId): boolean => {
  const descriptor = AGENT_DESCRIPTORS[agentId];
  if (descriptor === undefined) return false;
  const scopes = descriptor.subagents?.scopes;
  return scopes?.includes("user") ?? false;
};

/**
 * Why AXM will not resolve a user-scope directory for this agent.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const userScopeRefusal = (args: {
  readonly agentId: ConfigurableAgentId;
  readonly agentName: string;
  readonly type: UserScopedExtension;
}): string =>
  declaresUserScope(args.agentId)
    ? `AXM workspace setup manages only project-scope ${args.type} for ${args.agentName}; ${args.agentName} supports user-scope ${args.type} natively`
    : `AXM has not established a native user-scope ${args.type} target for ${args.agentName}`;
