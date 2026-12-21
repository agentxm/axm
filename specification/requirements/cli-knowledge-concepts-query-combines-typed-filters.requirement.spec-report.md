---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/query/combines-typed-filters.requirement.spec.md#query-filters-jointly-select-matching-concepts"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Query filters jointly select matching concepts

## Statement

When a Knowledge query supplies text, field, property, metadata, lifecycle, tag, or bundle filters, AXM shall return only concepts satisfying every supplied filter with the selected operator.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/combines-typed-filters`.

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

- [`apps/cli/src/root/knowledge/concepts/query.ts`](<../../apps/cli/src/root/knowledge/concepts/query.ts>)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Acceptance platform checks in combines-typed-filters.test.ts](<../../packages/core/workspace-features/src/knowledge-query/query/combines-typed-filters.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/query/combines-typed-filters.requirement.spec.md#query-filters-jointly-select-matching-concepts>)
