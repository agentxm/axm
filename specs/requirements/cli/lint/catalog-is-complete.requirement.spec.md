---
type: requirement-spec
id: cli_lint_catalog-is-complete
verification:
  - name: "Memory checks in catalog-is-complete.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/catalog-is-complete.test.ts
---

# Every supported lint rule has a stable default and input scope

## Statement

The lint rule catalog shall expose exactly the accepted rule identities, and each rule shall declare its accepted default severity and the filesystem views (filesystem, git-index) it observes.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/catalog-is-complete`.

- [`packages/core/workspace-features/src/linting/catalog/catalog-metadata.test.ts`](../../../../packages/core/workspace-features/src/linting/catalog/catalog-metadata.test.ts)

- [`packages/core/workspace-kernel/src/workspace-state/desired/settings/generated-schema.test.ts`](../../../../packages/core/workspace-kernel/src/workspace-state/desired/settings/generated-schema.test.ts)

## Evidence

Memory checks using contract, decision-table (per-change).

Rule identity, default severity, and input scope are properties of the composed catalog itself; reading them needs nothing but the catalog.
