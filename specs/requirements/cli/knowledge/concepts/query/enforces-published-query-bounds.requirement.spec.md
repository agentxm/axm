---
type: requirement-spec
id: cli_knowledge_concepts_query_enforces-published-query-bounds
verification:
  - name: "Memory checks in enforces-published-query-bounds.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/query/enforces-published-query-bounds.test.ts
---

# Query passage bounds follow the published discovery limits

## Statement

When a Knowledge query selects passage bounds, AXM shall accept only whole-number passage limits from 0 through 10 and passage lengths from 1 through 2000.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/enforces-published-query-bounds`.

- [`packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`](../../../../../../packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts)

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

## Evidence

Memory checks using example (per-change).
