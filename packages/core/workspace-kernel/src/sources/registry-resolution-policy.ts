/**
 * Registry resolution policy port.
 *
 * The registry host provider owns index retrieval, ref mapping, and archive
 * probing; which version a request selects under the minimum-release-age
 * policy is application policy that lives in `@agentxm/workspace-kernel/resolution`.
 * This integration may not import that core package, so it declares the
 * port and the composition root binds the policy.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import * as Context from "effect/Context";

import type {
  NamedRegistryCandidate,
  NamedRegistryFindOptions,
  NamedRegistryVersionDecision,
} from "@agentxm/extension-model/unstable/sources/source-host-provider";
import type { ExtensionIndex } from "@agentxm/registry-protocol/unstable/registry/schema";

/** The official AXM skill's CLI compatibility is only available in its package. */
export const requiresAxmSkillProbe = (options: NamedRegistryFindOptions): boolean =>
  options.type === OFFICIAL_AXM_SKILL.type &&
  options.owner === OFFICIAL_AXM_SKILL.owner &&
  options.name === OFFICIAL_AXM_SKILL.name;

/**
 * Decisions the registry provider delegates to the resolution policy.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface RegistryResolutionPolicyService {
  /** One index decision, including the order for optional archive probes. */
  readonly assess: (
    index: ExtensionIndex,
    options: NamedRegistryFindOptions,
  ) => {
    readonly decision: NamedRegistryVersionDecision;
    readonly probeCandidates?: ReadonlyArray<NamedRegistryCandidate>;
  };
}

/**
 * @experimental This API is unstable and may change without notice.
 */
export class RegistryResolutionPolicy extends Context.Service<
  RegistryResolutionPolicy,
  RegistryResolutionPolicyService
>()("@agentxm/workspace-kernel/sources/registry-resolution-policy/RegistryResolutionPolicy") {}
