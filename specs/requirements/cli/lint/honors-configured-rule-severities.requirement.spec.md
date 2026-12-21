---
type: requirement-spec
id: cli_lint_honors-configured-rule-severities
verification:
  - name: "Acceptance platform checks in honors-configured-rule-severities.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/honors-configured-rule-severities.test.ts
  - name: "Additional process checks in lint.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lint.e2e.test.ts
---

# Local lint honors configured rule severities

## Statement

For each lint rule, lint shall report findings at the severity axm.json configures, suppress the rule when configured off, and apply the catalog default when unconfigured.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/honors-configured-rule-severities`.

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using decision-table (per-change).

Severity resolution reads the workspace's own settings document and decides the reported finding and summary; no process boundary adjudicates it.
