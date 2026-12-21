---
type: requirement-spec
id: cli_lint_fix-repairs-only-determined-state
verification:
  - name: "Platform checks in fix-repairs-only-determined-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/run/fix-repairs-only-determined-state.test.ts
---

# Lint fix requires known ownership and unambiguous content

## Statement

When lint runs with --fix, it shall normalize only instruction aliases fully determined by local authority, without network access or general workspace reconciliation, and shall fail with a conflict without touching the workspace when a target is unowned or its desired content is ambiguous. It shall read the lockfile before any write, refusing a lockfile version this CLI does not read untouched, and shall record the projection rows of what it repaired in the same transaction.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/fix-repairs-only-determined-state`.

## Evidence

Platform checks using example (per-change).

A repair is a write to a real working tree, so the decisive evidence is the tree itself: the alias that appears, and the authored file that is still byte-identical afterwards.
