---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-modified-projections-and-unknown-fences.requirement.spec.md#lint-reports-edited-projections-and-axm-fences-it-does-not-manage"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports edited projections and AXM fences it does not manage

## Statement

A workspace lint run shall report, as information, each recorded projection unit whose bytes differ from the output digest AXM last recorded for it, comparing a whole file directly and a region through its body only, naming the path, that AXM replaces it when its inputs change, and where to make the change instead; and shall report, as information, each AXM fence outside the region vocabulary in the canonical instruction file or .gitignore with its path and line, saying it is left untouched. Fences inside Markdown code blocks shall not be reported, and the run shall change no file.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-modified-projections-and-unknown-fences`.

- [`workspace/projections/fences-are-name-only-and-top-level`](<workspace-projections-fences-are-name-only-and-top-level.requirement.spec-report.md>)

- [`workspace/lockfile/records-projection-currency`](<workspace-lockfile-records-projection-currency.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Recorded rows are a real lockfile and the compared bytes are real files under a temporary workspace; production lint reads both without mutating either.

## Verification

- [Platform checks in reports-modified-projections-and-unknown-fences.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-modified-projections-and-unknown-fences.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-modified-projections-and-unknown-fences.requirement.spec.md#lint-reports-edited-projections-and-axm-fences-it-does-not-manage>)
