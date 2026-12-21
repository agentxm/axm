---
type: requirement-spec
id: cli_lint_observes-selected-filesystem-view
verification:
  - name: "Acceptance process checks in observes-selected-filesystem-view.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.test.ts
  - name: "Additional process checks in lint.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lint.e2e.test.ts
  - name: "Additional platform checks in workspace-mutation.windows.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts
---

# Lint observes only the selected filesystem view

## Statement

When lint runs without --fix, it shall evaluate only the selected view — the staged content and its index fingerprint for git-index, the live filesystem for filesystem — including which official AXM skill package that view's settings and lock state select, report diagnostic locations against the selected workspace rather than any snapshot of it, and leave the Git index unchanged.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/observes-selected-filesystem-view`.

- [`cli/lint/reports-facts-without-mutation`](reports-facts-without-mutation.requirement.spec.md)

## Evidence

Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Process checks using example (per-change).

Only a real Git index, driven through the git executable, can hold staged content that differs from the working tree, yield the index fingerprint, and show afterwards that the index and status were left untouched; an in-memory run has no Git index to observe.
