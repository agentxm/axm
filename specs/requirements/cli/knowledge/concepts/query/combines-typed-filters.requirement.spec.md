---
type: requirement-spec
id: cli_knowledge_concepts_query_combines-typed-filters
verification:
  - name: "Acceptance platform checks in combines-typed-filters.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/query/combines-typed-filters.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Query filters jointly select matching concepts

## Statement

When a Knowledge query supplies text, field, property, metadata, lifecycle, tag, or bundle filters, AXM shall return only concepts satisfying every supplied filter with the selected operator.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/combines-typed-filters`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

- [`apps/cli/src/root/knowledge/concepts/query.ts`](../../../../../../apps/cli/src/root/knowledge/concepts/query.ts)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
