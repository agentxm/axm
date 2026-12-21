---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/catalog-is-complete.requirement.spec.md#every-supported-lint-rule-has-a-stable-default-and-input-scope"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every supported lint rule has a stable default and input scope

## Statement

The lint rule catalog shall expose exactly the accepted rule identities, and each rule shall declare its accepted default severity and the filesystem views (filesystem, git-index) it observes.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/catalog-is-complete`.

- [`packages/core/workspace-features/src/linting/catalog/catalog-metadata.test.ts`](<../../packages/core/workspace-features/src/linting/catalog/catalog-metadata.test.ts>)

- [`packages/core/workspace-kernel/src/workspace-state/desired/settings/generated-schema.test.ts`](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/generated-schema.test.ts>)

## Evidence

Memory checks using contract, decision-table (per-change).

Rule identity, default severity, and input scope are properties of the composed catalog itself; reading them needs nothing but the catalog.

## Verification

- [Memory checks in catalog-is-complete.test.ts](<../../packages/core/workspace-features/src/linting/catalog/catalog-is-complete.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/catalog-is-complete.requirement.spec.md#every-supported-lint-rule-has-a-stable-default-and-input-scope>)
