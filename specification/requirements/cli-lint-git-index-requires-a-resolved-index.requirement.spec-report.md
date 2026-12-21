---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/git-index-requires-a-resolved-index.requirement.spec.md#git-index-lint-requires-a-resolved-project-index"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Git-index lint requires a resolved project index

## Statement

When lint selects the Git index outside a Git repository, while its index contains unresolved merge entries, with --scope user, or together with --fix, AXM shall refuse the request explaining why that view cannot be evaluated, without changing the index or the working tree.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/git-index-requires-a-resolved-index`.

- [`cli/lint/observes-selected-filesystem-view`](<cli-lint-observes-selected-filesystem-view.requirement.spec-report.md>)

- [`packages/core/workspace-features/src/linting/run/staged-workspace.test.ts`](<../../packages/core/workspace-features/src/linting/run/staged-workspace.test.ts>)

- [`apps/cli/help/topics/git-hooks.md`](<../../apps/cli/help/topics/git-hooks.md>)

## Evidence

Process checks using decision-table, example (per-change).

Only a real Git repository driven through the git executable can hold an unmerged index stage, so the refusals and the untouched index and working tree are established against real repositories; the built CLI adjudicates nothing this rule decides.

## Verification

- [Process checks in git-index-requires-a-resolved-index.test.ts](<../../packages/core/workspace-features/src/linting/run/git-index-requires-a-resolved-index.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/git-index-requires-a-resolved-index.requirement.spec.md#git-index-lint-requires-a-resolved-project-index>)
