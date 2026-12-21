---
type: requirement-spec
id: cli_lint_normal-and-strict-runs-fail-by-severity
verification:
  - name: "Acceptance platform checks in normal-and-strict-runs-fail-by-severity.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/normal-and-strict-runs-fail-by-severity.test.ts
  - name: "Additional process checks in lint.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lint.e2e.test.ts
---

# Lint fails a normal run on errors and a strict run on warnings as well

## Statement

When lint finishes, a normal run shall fail only when an error finding exists, a --strict run shall fail when an error or warning finding exists, and both runs shall succeed on informational or no findings while reporting the same findings and summary.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/normal-and-strict-runs-fail-by-severity`.

- [`cli/lint/honors-configured-rule-severities`](honors-configured-rule-severities.requirement.spec.md)

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using decision-table (per-change).

The pass/fail verdict is the feature's own typed outcome; mapping it onto a process exit code is the CLI's separate rule.
