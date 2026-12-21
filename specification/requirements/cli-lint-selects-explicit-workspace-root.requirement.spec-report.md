---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/selects-explicit-workspace-root.requirement.spec.md#an-explicit-lint-workspace-selects-its-exact-root"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An explicit lint workspace selects its exact root

## Statement

Lint shall use an explicit workspace as its exact root, including a nested staged workspace, select the repository root for staged lint only when the workspace is omitted, and reject an explicit workspace with user scope as usage.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/selects-explicit-workspace-root`.

## Evidence

Process checks using example (per-change).

A real repository and Git index distinguish an explicitly selected nested workspace from repository-root discovery.

## Verification

- [Process checks in selects-explicit-workspace-root.test.ts](<../../packages/core/workspace-features/src/linting/run/selects-explicit-workspace-root.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/selects-explicit-workspace-root.requirement.spec.md#an-explicit-lint-workspace-selects-its-exact-root>)
