---
type: requirement-spec
id: cli_lint_reports-modified-projections-and-unknown-fences
verification:
  - name: "Platform checks in reports-modified-projections-and-unknown-fences.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/reports-modified-projections-and-unknown-fences.test.ts
---

# Lint reports edited projections and AXM fences it does not manage

## Statement

A workspace lint run shall report, as information, each recorded projection unit whose bytes differ from the output digest AXM last recorded for it, comparing a whole file directly and a region through its body only, naming the path, that AXM replaces it when its inputs change, and where to make the change instead; and shall report, as information, each AXM fence outside the region vocabulary in the canonical instruction file or .gitignore with its path and line, saying it is left untouched. Fences inside Markdown code blocks shall not be reported, and the run shall change no file.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-modified-projections-and-unknown-fences`.

- [`workspace/projections/fences-are-name-only-and-top-level`](../../workspace/projections/fences-are-name-only-and-top-level.requirement.spec.md)

- [`workspace/lockfile/records-projection-currency`](../../workspace/lockfile/records-projection-currency.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Recorded rows are a real lockfile and the compared bytes are real files under a temporary workspace; production lint reads both without mutating either.
