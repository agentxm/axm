import { describe, expect, it } from "@effect/vitest";

import {
  AXM_SKILL_CLI_VERSION_METADATA_KEY,
  AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY,
  evaluateAxmSkillCompatibility as evaluatePolicy,
  validateAxmSkillCliVersionRange,
  type AxmSkillCompatibilityInput,
  renderAxmSkillCompatibility,
} from "./index.js";

const evaluateAxmSkillCompatibility = (input: AxmSkillCompatibilityInput) =>
  renderAxmSkillCompatibility(evaluatePolicy(input));

const SKILL_VERSION = "1.2.0";

describe("validateAxmSkillCliVersionRange", () => {
  it.each([
    ["1.2.3", true],
    [">=1.2.0 <1.3.0", true],
    ["1.x", false],
    [">=1.2.0", false],
    ["<2.0.0", false],
    [">=1.0.0 <2.0.0 || >=3.0.0", false],
  ] as const)("classifies %s as valid=%s", (range, valid) => {
    expect(validateAxmSkillCliVersionRange(range).valid).toBe(valid);
  });
});

describe("evaluateAxmSkillCompatibility", () => {
  it("upgrades an older CLI before re-evaluating the unchanged official skill", () => {
    const result = evaluateAxmSkillCompatibility({
      cliVersion: "1.1.9",
      skill: {
        manifestVersion: SKILL_VERSION,
        source: "workspace",
        authority: "workspace",
        metadata: {
          [AXM_SKILL_CLI_VERSION_METADATA_KEY]: SKILL_VERSION,
          [AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY]: ">=1.2.0 <1.3.0",
        },
      },
    });

    expect(result.recovery).toMatchObject({
      action: "upgrade-cli",
      targetCliVersion: SKILL_VERSION,
      nextAction: "axm upgrade",
    });
  });

  it("rejects an unbounded declared range that the running CLI satisfies", () => {
    const result = evaluateAxmSkillCompatibility({
      cliVersion: "1.2.3",
      skill: {
        manifestVersion: SKILL_VERSION,
        source: null,
        authority: null,
        metadata: {
          [AXM_SKILL_CLI_VERSION_METADATA_KEY]: SKILL_VERSION,
          [AXM_SKILL_CLI_VERSION_RANGE_METADATA_KEY]: ">=1.0.0",
        },
      },
    });

    expect(result).toMatchObject({
      status: "incompatible",
      reasonCode: "compatibility-metadata-malformed",
    });
  });
});
