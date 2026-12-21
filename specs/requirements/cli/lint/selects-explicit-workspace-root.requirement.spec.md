---
type: requirement-spec
id: cli_lint_selects-explicit-workspace-root
verification:
  - name: "Process checks in selects-explicit-workspace-root.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/selects-explicit-workspace-root.test.ts
---

# An explicit lint workspace selects its exact root

## Statement

Lint shall use an explicit workspace as its exact root, including a nested staged workspace, select the repository root for staged lint only when the workspace is omitted, and reject an explicit workspace with user scope as usage.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/selects-explicit-workspace-root`.

## Evidence

Process checks using example (per-change).

A real repository and Git index distinguish an explicitly selected nested workspace from repository-root discovery.
