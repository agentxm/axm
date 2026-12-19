/**
 * Identity of the official AXM skill.
 *
 * The CLI bundles this skill, the AgentXM Registry publishes it, and
 * compatibility policy, bundled installation, and lint all recognize it. Each
 * of them derives the owner, name, and qualified name from this one record.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { toExtensionTypePlural } from "./extensions/common.js";
import { AGENTXM_REGISTRY_URL } from "./recommendations/agent-extensions.js";

const owner = "@agentxm";
const type = "skill";
const name = "axm";

/**
 * The qualified name of an official skill declared under `skillName`. The CLI
 * bundles official skills, and a bundled settings entry names one of them.
 */
export const officialSkillFqn = (skillName: string): string =>
  `${owner}/${toExtensionTypePlural(type)}/${skillName}`;

export const OFFICIAL_AXM_SKILL = {
  owner,
  type,
  name,
  /** The qualified name, `@agentxm/skills/axm`. */
  fqn: officialSkillFqn(name),
  /** The Registry that publishes the skill. */
  registryUrl: AGENTXM_REGISTRY_URL,
} as const;
