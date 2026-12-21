---
type: requirement-spec
id: cli_lint_skills-follow-native-location-observations
verification:
  - name: "Platform checks in skills-follow-native-location-observations.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/skills-follow-native-location-observations.test.ts
---

# Skill lint reports required native locations independently of membership

## Statement

When lint evaluates Skill realization, it shall report missing shared-policy locations even without configured agents and missing required primary locations even when an additional read location is populated, shall accept owned physical aliases, and shall distinguish preserved foreign content from owned output that contradicts disabled intent.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/skills-follow-native-location-observations`.

- [`workspace/skills/physical-locations-include-shared-policy`](../../workspace/skills/physical-locations-include-shared-policy.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Production lint reads native temporary workspace files and links; filesystem snapshots observe findings, repairs and read-only behavior.
