---
type: requirement-spec
id: cli_lint_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/preview-is-pure.test.ts
---

# Lint fix preview describes offline normalization without applying it

## Statement

When lint runs with --fix --preview, it shall report eligible instruction-alias normalization without changing workspace state or accessing a registry, and applying the same local state shall normalize those aliases without performing general workspace reconciliation.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/lint/preview-is-pure`.

- [`cli/lint/fix-repairs-only-determined-state`](fix-repairs-only-determined-state.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
