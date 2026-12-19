import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import * as Schema from "effect/Schema";
import * as semver from "semver";

export const AXM_SKILL_CLI_VERSION_METADATA_KEY = "axm.sh/cli-version";
export const AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY = "axm.sh/cli-version-range";

const AxmSkillCompatibilityReasonSchema = Schema.Literals([
  "cli-version-unavailable",
  "axm-skill-missing",
  "axm-skill-manifest-invalid",
  "compatibility-metadata-missing",
  "compatibility-metadata-malformed",
  "skill-release-mismatch",
  "skill-release-range-mismatch",
  "cli-version-incompatible",
] as const);
type AxmSkillCompatibilityReason = typeof AxmSkillCompatibilityReasonSchema.Type;

const AxmSkillCompatibilityRecoveryActionSchema = Schema.Literals([
  "none",
  "inspect-cli",
  "upgrade-cli",
  "update-registry-skill",
  "install-bundled-skill",
  "preserve-authored-skill",
] as const);

export const AxmSkillCompatibilityRecoverySchema = Schema.Struct({
  action: AxmSkillCompatibilityRecoveryActionSchema,
  targetCliVersion: Schema.NullOr(Schema.String),
  targetSkillVersion: Schema.NullOr(Schema.String),
});
export type AxmSkillCompatibilityRecovery = typeof AxmSkillCompatibilityRecoverySchema.Type;

export const AxmSkillCompatibilitySchema = Schema.Struct({
  status: Schema.Literals(["compatible", "incompatible"] as const),
  cliVersion: Schema.NullOr(Schema.String),
  skillVersion: Schema.NullOr(Schema.String),
  source: Schema.NullOr(Schema.String),
  declaredCliVersion: Schema.NullOr(Schema.String),
  declaredCliVersionRange: Schema.NullOr(Schema.String),
  reasonCode: Schema.NullOr(AxmSkillCompatibilityReasonSchema),
  detail: Schema.NullOr(Schema.String),
  recovery: AxmSkillCompatibilityRecoverySchema,
});
export type AxmSkillCompatibility = typeof AxmSkillCompatibilitySchema.Type;

/**
 * Who is authoritative for the selected official skill's content, which
 * decides the workspace recovery. Content under no recognized authority
 * recovers through the bundled skill.
 */
export type AxmSkillSourceAuthority = "registry" | "bundled" | "workspace";

export interface AxmSkillCompatibilityCandidate {
  readonly manifestVersion: string | null;
  readonly metadata: Readonly<Record<string, string>> | null;
  /** The rendered source the report names. */
  readonly source: string | null;
  readonly authority: AxmSkillSourceAuthority | null;
}

export interface AxmSkillCompatibilityInput {
  readonly cliVersion: string | null;
  readonly skill: AxmSkillCompatibilityCandidate | null;
}

export type AxmSkillCliVersionRangeValidation =
  { readonly valid: true } | { readonly valid: false };

const wildcardRangePattern = /(?:^|[.\s])(?:[xX*])(?:$|[.\s])/u;
const compatibilitySatisfies = (version: string, range: string): boolean =>
  semver.satisfies(version, range, { includePrerelease: true });

const comparatorSetIsBounded = (comparators: ReadonlyArray<semver.Comparator>): boolean => {
  let hasLowerBound = false;
  let hasUpperBound = false;

  for (const comparator of comparators) {
    if (comparator.value.length === 0) continue;
    switch (comparator.operator) {
      case "":
        hasLowerBound = true;
        hasUpperBound = true;
        break;
      case ">":
      case ">=":
        hasLowerBound = true;
        break;
      case "<":
      case "<=":
        hasUpperBound = true;
        break;
    }
  }

  return hasLowerBound && hasUpperBound;
};

/**
 * Check for a bounded semantic version range. Malformed and unbounded ranges return an
 * invalid result.
 *
 * @example
 * ```ts
 * import { validateAxmSkillCliVersionRange } from "@agentxm/cli-maintenance/official-skill/domain"
 *
 * validateAxmSkillCliVersionRange(">=1.0.0 <2.0.0")
 * ```
 */
export const validateAxmSkillCliVersionRange = (
  value: string,
): AxmSkillCliVersionRangeValidation => {
  if (value.length === 0 || value.trim() !== value || wildcardRangePattern.test(value)) {
    return { valid: false };
  }
  if (semver.validRange(value) === null) return { valid: false };

  try {
    const range = new semver.Range(value);
    return range.set.length > 0 && range.set.every(comparatorSetIsBounded)
      ? { valid: true }
      : { valid: false };
  } catch {
    return { valid: false };
  }
};

interface CompatibilityFields {
  readonly cliVersion: string | null;
  readonly skillVersion: string | null;
  readonly source: string | null;
  readonly declaredCliVersion: string | null;
  readonly declaredCliVersionRange: string | null;
}

type CompatibilityWithoutRecovery = Omit<AxmSkillCompatibility, "recovery">;

const bundledSkillRecovery = (cliVersion: string): AxmSkillCompatibilityRecovery => ({
  action: "install-bundled-skill",
  targetCliVersion: cliVersion,
  targetSkillVersion: cliVersion,
});

const registrySkillRecovery = (cliVersion: string): AxmSkillCompatibilityRecovery => ({
  action: "update-registry-skill",
  targetCliVersion: cliVersion,
  targetSkillVersion: cliVersion,
});

const deriveRecovery = (
  compatibility: CompatibilityWithoutRecovery,
  authority: AxmSkillSourceAuthority | null,
): AxmSkillCompatibilityRecovery => {
  if (compatibility.status === "compatible") {
    return {
      action: "none",
      targetCliVersion: compatibility.cliVersion,
      targetSkillVersion: compatibility.skillVersion,
    };
  }

  if (compatibility.cliVersion === null) {
    return {
      action: "inspect-cli",
      targetCliVersion: null,
      targetSkillVersion: compatibility.skillVersion,
    };
  }

  if (
    compatibility.reasonCode === "cli-version-incompatible" &&
    compatibility.declaredCliVersionRange !== null
  ) {
    const minimum = semver.minVersion(compatibility.declaredCliVersionRange);
    if (minimum !== null && semver.lt(compatibility.cliVersion, minimum)) {
      return {
        action: "upgrade-cli",
        targetCliVersion: compatibility.declaredCliVersion ?? minimum.version,
        targetSkillVersion: compatibility.skillVersion,
      };
    }
  }

  if (authority === "workspace") {
    return {
      action: "preserve-authored-skill",
      targetCliVersion: compatibility.cliVersion,
      targetSkillVersion: compatibility.cliVersion,
    };
  }

  if (authority === "registry") {
    return registrySkillRecovery(compatibility.cliVersion);
  }

  return bundledSkillRecovery(compatibility.cliVersion);
};

const withRecovery = (
  compatibility: CompatibilityWithoutRecovery,
  authority: AxmSkillSourceAuthority | null,
): AxmSkillCompatibility => ({
  ...compatibility,
  recovery: deriveRecovery(compatibility, authority),
});

/**
 * Evaluate the declared CLI range against the candidate and return recovery guidance for
 * incompatibility.
 */
export const evaluateAxmSkillCompatibility = (
  input: AxmSkillCompatibilityInput,
): AxmSkillCompatibility => {
  const cliVersion = input.cliVersion === null ? null : semver.valid(input.cliVersion);
  const skillVersion = input.skill?.manifestVersion ?? null;
  const source = input.skill?.source ?? null;
  const declaredCliVersion = input.skill?.metadata?.[AXM_SKILL_CLI_VERSION_METADATA_KEY] ?? null;
  const declaredCliVersionRange =
    input.skill?.metadata?.[AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY] ?? null;
  const fields = {
    cliVersion,
    skillVersion,
    source,
    declaredCliVersion,
    declaredCliVersionRange,
  } satisfies CompatibilityFields;
  const authority = input.skill?.authority ?? null;
  const incompatible = (
    reasonCode: AxmSkillCompatibilityReason,
    detail: string,
  ): AxmSkillCompatibility =>
    withRecovery({ status: "incompatible", ...fields, reasonCode, detail }, authority);

  if (cliVersion === null) {
    return incompatible(
      "cli-version-unavailable",
      "The running AXM CLI version is unavailable or invalid.",
    );
  }
  if (input.skill === null) {
    return incompatible(
      "axm-skill-missing",
      `The official ${OFFICIAL_AXM_SKILL.fqn} skill is not installed.`,
    );
  }
  const validSkillVersion =
    input.skill.manifestVersion === null ? null : semver.valid(input.skill.manifestVersion);
  if (validSkillVersion === null) {
    return incompatible(
      "axm-skill-manifest-invalid",
      "The official AXM skill manifest has a missing or invalid version.",
    );
  }
  if (declaredCliVersion === null || declaredCliVersionRange === null) {
    return incompatible(
      "compatibility-metadata-missing",
      `The official AXM skill must declare ${AXM_SKILL_CLI_VERSION_METADATA_KEY} and ${AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY}.`,
    );
  }
  if (
    semver.valid(declaredCliVersion) === null ||
    !validateAxmSkillCliVersionRange(declaredCliVersionRange).valid
  ) {
    return incompatible(
      "compatibility-metadata-malformed",
      "The official AXM skill compatibility metadata must contain an exact release and a bounded, wildcard-free semver range.",
    );
  }
  if (validSkillVersion !== declaredCliVersion) {
    return incompatible(
      "skill-release-mismatch",
      `The AXM skill manifest reports ${validSkillVersion}, but ${AXM_SKILL_CLI_VERSION_METADATA_KEY} reports ${declaredCliVersion}.`,
    );
  }
  if (!compatibilitySatisfies(declaredCliVersion, declaredCliVersionRange)) {
    return incompatible(
      "skill-release-range-mismatch",
      `The AXM skill release ${declaredCliVersion} is outside its declared CLI range ${declaredCliVersionRange}.`,
    );
  }
  if (!compatibilitySatisfies(cliVersion, declaredCliVersionRange)) {
    return incompatible(
      "cli-version-incompatible",
      `AXM CLI ${cliVersion} is outside the official AXM skill range ${declaredCliVersionRange}.`,
    );
  }

  return withRecovery(
    { status: "compatible", ...fields, reasonCode: null, detail: null },
    authority,
  );
};
