---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/observes-selected-filesystem-view.requirement.spec.md#lint-observes-only-the-selected-filesystem-view"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint observes only the selected filesystem view

## Statement

When lint runs without --fix, it shall evaluate only the selected view — the staged content and its index fingerprint for git-index, the live filesystem for filesystem — including which official AXM skill package that view's settings and lock state select, report diagnostic locations against the selected workspace rather than any snapshot of it, and leave the Git index unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/observes-selected-filesystem-view`.

- [`cli/lint/reports-facts-without-mutation`](<cli-lint-reports-facts-without-mutation.requirement.spec-report.md>)

## Evidence

Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Process checks using example (per-change).

Only a real Git index, driven through the git executable, can hold staged content that differs from the working tree, yield the index fingerprint, and show afterwards that the index and status were left untouched; an in-memory run has no Git index to observe.

## Verification

- [Acceptance process checks in observes-selected-filesystem-view.test.ts](<../../packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.test.ts>)
- [Additional process checks in lint.e2e.test.ts](<../../apps/cli-e2e/src/lint.e2e.test.ts>)
- [Additional platform checks in workspace-mutation.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/observes-selected-filesystem-view.requirement.spec.md#lint-observes-only-the-selected-filesystem-view>)
