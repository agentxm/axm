---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/normal-and-strict-runs-fail-by-severity.requirement.spec.md#lint-fails-a-normal-run-on-errors-and-a-strict-run-on-warnings-as-well"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint fails a normal run on errors and a strict run on warnings as well

## Statement

When lint finishes, a normal run shall fail only when an error finding exists, a --strict run shall fail when an error or warning finding exists, and both runs shall succeed on informational or no findings while reporting the same findings and summary.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/normal-and-strict-runs-fail-by-severity`.

- [`cli/lint/honors-configured-rule-severities`](<cli-lint-honors-configured-rule-severities.requirement.spec-report.md>)

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using decision-table (per-change).

The pass/fail verdict is the feature's own typed outcome; mapping it onto a process exit code is the CLI's separate rule.

## Verification

- [Acceptance platform checks in normal-and-strict-runs-fail-by-severity.test.ts](<../../packages/core/workspace-features/src/linting/run/normal-and-strict-runs-fail-by-severity.test.ts>)
- [Additional process checks in lint.e2e.test.ts](<../../apps/cli-e2e/src/lint.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/normal-and-strict-runs-fail-by-severity.requirement.spec.md#lint-fails-a-normal-run-on-errors-and-a-strict-run-on-warnings-as-well>)
