---
type: requirement-spec
id: cli_lint_reports-broken-native-output-links
verification:
  - name: "Platform checks in reports-broken-native-output-links.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/reports-broken-native-output-links.test.ts
---

# Broken native links are counted by physical entry without shadow warnings

## Statement

Lint shall report each dangling native skill or subagent link once with its path and target, exclude it from same-name collisions, and distinguish failed observations from missing targets without modifying links or targets.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-broken-native-output-links`.

## Evidence

Platform checks using example (per-change).

Production lint observes real temporary project and user directories containing dangling links and a loop.
