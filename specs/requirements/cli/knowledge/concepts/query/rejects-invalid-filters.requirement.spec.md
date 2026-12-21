---
type: requirement-spec
id: cli_knowledge_concepts_query_rejects-invalid-filters
verification:
  - name: "Memory checks in rejects-invalid-filters.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-filters.test.ts
---

# Invalid query filters fail validation

## Statement

When a Knowledge query contains an unknown field, malformed property pointer, unsupported operator, or empty filter value, AXM shall reject the query as a validation failure.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/rejects-invalid-filters`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- [`apps/cli/src/root/knowledge/concepts/query.ts`](../../../../../../apps/cli/src/root/knowledge/concepts/query.ts)

## Evidence

Memory checks using example (per-change).
