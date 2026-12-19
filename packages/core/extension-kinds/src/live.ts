/**
 * Environment-backed layers of the seven extension kinds: each kind's manager
 * behind the kernel's manager tag. Only composition roots import this module.
 *
 * @experimental All exports from this module are unstable and may change without notice.
 * @packageDocumentation
 */

import * as Layer from "effect/Layer";
import { HookManagerLive } from "./hooks/live.js";
import { RuleManagerLive } from "./rules/live.js";
import { KnowledgeManagerLive } from "./knowledge/live.js";
import { McpConnectionManagerLive } from "./mcp-connections/live.js";
import { PackManagerLive } from "./packs/live.js";
import { SkillManagerLive } from "./skills/live.js";
import { SubagentManagerLive } from "./subagents/live.js";

export {
  HookManagerLive,
  KnowledgeManagerLive,
  McpConnectionManagerLive,
  PackManagerLive,
  RuleManagerLive,
  SkillManagerLive,
  SubagentManagerLive,
};

/**
 * Every kind's manager, as a composition root
 * provides them. Leaf managers are independent; the Pack manager drives its
 * members through them.
 */
export const ExtensionKindsLive = Layer.provideMerge(
  PackManagerLive,
  Layer.mergeAll(
    RuleManagerLive,
    HookManagerLive,
    McpConnectionManagerLive,
    SkillManagerLive,
    SubagentManagerLive,
    KnowledgeManagerLive,
  ),
);
