import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import * as Layer from "effect/Layer";
import { AxmSkillCompatibilityPolicy } from "../application/index.js";
import { evaluateAxmSkillCompatibility } from "../domain/index.js";

/**
 * Bind the running CLI version for compatibility checks. Pass null when the version is unknown.
 *
 * @example
 * ```ts
 * import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition"
 *
 * makeAxmSkillCompatibilityPolicyLayer("1.2.3")
 * ```
 */
export const makeAxmSkillCompatibilityPolicyLayer = (
  cliVersion: string | null,
): Layer.Layer<AxmSkillCompatibilityPolicy> =>
  Layer.succeed(AxmSkillCompatibilityPolicy, {
    evaluate: (input) =>
      input.fqn === OFFICIAL_AXM_SKILL.fqn
        ? evaluateAxmSkillCompatibility({ cliVersion, skill: input.candidate })
        : null,
  });
