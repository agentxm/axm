---
type: requirement-spec
id: cli_lint_undeclared-official-skill-is-informational
verification:
  - name: "Acceptance platform checks in undeclared-official-skill-is-informational.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/undeclared-official-skill-is-informational.test.ts
  - name: "Additional process checks in lint.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/lint.e2e.test.ts
---

# Lint reports an undeclared official AXM skill as informational

## Statement

When the workspace does not declare the official AXM skill, lint shall report one informational finding for the declared-skill rule, shall report no compatibility finding or compatibility result, and shall succeed; official-skill content that happens to be on disk, or another owner's skill named axm, shall not change that.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/undeclared-official-skill-is-informational`.

- Supersedes `cli/lint/official-skill-findings-follow-declared-intent`.

## Evidence

Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.

Platform checks using decision-table (per-change).

The rule reads a declaration and a canonical package off a real workspace directory; nothing about it needs a process.
