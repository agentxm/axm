---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-broken-native-output-links.requirement.spec.md#broken-native-links-are-counted-by-physical-entry-without-shadow-warnings"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Broken native links are counted by physical entry without shadow warnings

## Statement

Lint shall report each dangling native skill or subagent link once with its path and target, exclude it from same-name collisions, and distinguish failed observations from missing targets without modifying links or targets.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-broken-native-output-links`.

## Evidence

Platform checks using example (per-change).

Production lint observes real temporary project and user directories containing dangling links and a loop.

## Verification

- [Platform checks in reports-broken-native-output-links.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-broken-native-output-links.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-broken-native-output-links.requirement.spec.md#broken-native-links-are-counted-by-physical-entry-without-shadow-warnings>)
