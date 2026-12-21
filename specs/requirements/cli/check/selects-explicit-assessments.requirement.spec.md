---
type: requirement-spec
id: cli_check_selects-explicit-assessments
verification:
  - name: "Memory checks in selects-explicit-assessments.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/check/selects-explicit-assessments.test.ts
---

# Local checks assess exactly the requested categories

## Statement

A local check shall request compatibility, ownership, lint and convergence by default, accept an explicit nonempty subset of those categories, reject unknown or empty categories, and share duplicate category work without adding unrequested assessments.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/selects-explicit-assessments`.

## Evidence

Memory checks using example (per-change).

The assessment selector is evaluated directly; CLI parsing, workspace observations and actual assessment execution require separate boundary evidence.
