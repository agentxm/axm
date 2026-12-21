---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/skills-follow-native-location-observations.requirement.spec.md#skill-lint-reports-required-native-locations-independently-of-membership"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Skill lint reports required native locations independently of membership

## Statement

When lint evaluates Skill realization, it shall report missing shared-policy locations even without configured agents and missing required primary locations even when an additional read location is populated, shall accept owned physical aliases, and shall distinguish preserved foreign content from owned output that contradicts disabled intent.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/skills-follow-native-location-observations`.

- [`workspace/skills/physical-locations-include-shared-policy`](<workspace-skills-physical-locations-include-shared-policy.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

Production lint reads native temporary workspace files and links; filesystem snapshots observe findings, repairs and read-only behavior.

## Verification

- [Platform checks in skills-follow-native-location-observations.test.ts](<../../packages/core/workspace-features/src/linting/run/skills-follow-native-location-observations.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/skills-follow-native-location-observations.requirement.spec.md#skill-lint-reports-required-native-locations-independently-of-membership>)
