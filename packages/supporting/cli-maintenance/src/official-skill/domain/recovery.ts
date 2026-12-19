/** Recovery commands and the compatibility report for an evaluated official skill. */
import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import * as Schema from "effect/Schema";
import {
  AxmSkillCompatibilityRecoverySchema,
  AxmSkillCompatibilitySchema,
  type AxmSkillCompatibility,
  type AxmSkillCompatibilityRecovery,
} from "./policy.js";

const AXM_SKILL_BUNDLED_APPLY_COMMAND = `axm skills install ${OFFICIAL_AXM_SKILL.fqn} --bundled`;
export const AXM_SKILL_BUNDLED_PREVIEW_COMMAND = `${AXM_SKILL_BUNDLED_APPLY_COMMAND} --preview`;
const AXM_SKILL_REGISTRY_PREVIEW_COMMAND = "axm skills update axm --preview";
const AXM_SKILL_REGISTRY_APPLY_COMMAND = "axm skills update axm";

const AxmSkillCompatibilityRecoveryStepSchema = Schema.Struct({
  boundary: Schema.Literals(["executable", "workspace", "verification"] as const),
  command: Schema.String,
  preview: Schema.Boolean,
});
type AxmSkillCompatibilityRecoveryStep = typeof AxmSkillCompatibilityRecoveryStepSchema.Type;

/**
 * Display target versions with fallback text for missing versions.
 *
 * @example
 * ```ts
 * import { formatAxmSkillCompatibilityTarget } from "@agentxm/cli-maintenance/official-skill/domain"
 *
 * formatAxmSkillCompatibilityTarget({ targetCliVersion: "1.2.3", targetSkillVersion: null })
 * ```
 */
export const formatAxmSkillCompatibilityTarget = (target: {
  readonly targetCliVersion: string | null;
  readonly targetSkillVersion: string | null;
}): string =>
  `AXM CLI ${target.targetCliVersion ?? "unknown"} + official AXM skill ${target.targetSkillVersion ?? "unknown"}`;

const AxmSkillRecoveryReportSchema = Schema.Struct({
  ...AxmSkillCompatibilityRecoverySchema.fields,
  nextAction: Schema.NullOr(Schema.String),
  steps: Schema.Array(AxmSkillCompatibilityRecoveryStepSchema),
});
export type AxmSkillRecoveryReport = typeof AxmSkillRecoveryReportSchema.Type;
export const AxmSkillCompatibilityReportSchema = Schema.Struct({
  ...AxmSkillCompatibilitySchema.fields,
  recovery: AxmSkillRecoveryReportSchema,
});
export type AxmSkillCompatibilityReport = typeof AxmSkillCompatibilityReportSchema.Type;

const step = (
  boundary: AxmSkillCompatibilityRecoveryStep["boundary"],
  command: string,
  preview = false,
): AxmSkillCompatibilityRecoveryStep => ({ boundary, command, preview });

/** Choose commands only after the domain has selected the recovery action. */
export const renderAxmSkillRecovery = (
  recovery: AxmSkillCompatibilityRecovery,
): AxmSkillRecoveryReport => {
  const steps = (() => {
    switch (recovery.action) {
      case "none":
        return [];
      case "inspect-cli":
        return [step("verification", "axm --version"), step("verification", "axm lint")];
      case "upgrade-cli":
        return [step("executable", "axm upgrade"), step("verification", "axm lint")];
      case "preserve-authored-skill":
        return [step("verification", "axm help upgrade")];
      case "install-bundled-skill":
        return [
          step("workspace", AXM_SKILL_BUNDLED_PREVIEW_COMMAND, true),
          step("workspace", AXM_SKILL_BUNDLED_APPLY_COMMAND),
          step("verification", "axm lint"),
        ];
      case "update-registry-skill":
        return [
          step("workspace", AXM_SKILL_REGISTRY_PREVIEW_COMMAND, true),
          step("workspace", AXM_SKILL_REGISTRY_APPLY_COMMAND),
          step("verification", "axm lint"),
        ];
    }
  })();
  return { ...recovery, nextAction: steps[0]?.command ?? null, steps };
};

/**
 * Include actionable recovery steps in a compatibility report, preserving the original verdict.
 */
export const renderAxmSkillCompatibility = (
  compatibility: AxmSkillCompatibility,
): AxmSkillCompatibilityReport => ({
  ...compatibility,
  recovery: renderAxmSkillRecovery(compatibility.recovery),
});
