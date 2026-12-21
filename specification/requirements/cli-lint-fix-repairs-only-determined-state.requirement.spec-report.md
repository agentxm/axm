---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/fix-repairs-only-determined-state.requirement.spec.md#lint-fix-requires-known-ownership-and-unambiguous-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint fix requires known ownership and unambiguous content

## Statement

When lint runs with --fix, it shall normalize only instruction aliases fully determined by local authority, without network access or general workspace reconciliation, and shall fail with a conflict without touching the workspace when a target is unowned or its desired content is ambiguous. It shall read the lockfile before any write, refusing a lockfile version this CLI does not read untouched, and shall record the projection rows of what it repaired in the same transaction.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/fix-repairs-only-determined-state`.

## Evidence

Platform checks using example (per-change).

A repair is a write to a real working tree, so the decisive evidence is the tree itself: the alias that appears, and the authored file that is still byte-identical afterwards.

## Verification

- [Platform checks in fix-repairs-only-determined-state.test.ts](<../../packages/core/workspace-features/src/linting/run/fix-repairs-only-determined-state.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/fix-repairs-only-determined-state.requirement.spec.md#lint-fix-requires-known-ownership-and-unambiguous-content>)
