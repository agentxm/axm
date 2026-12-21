---
type: requirement-spec
id: cli_knowledge_concepts_enforces-published-result-limits
verification:
  - name: "Platform checks in enforces-published-result-limits.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/query/enforces-published-result-limits.test.ts
---

# Query and search accept the published result limits

## Statement

When a Knowledge query or search selects a result limit, AXM shall accept only whole-number limits from 1 through 100 and return no more than that many concepts on a page.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/enforces-published-result-limits`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../apps/cli/help/topics/knowledge.md)

- [`packages/core/workspace-features/src/knowledge-query/query/request.ts`](../../../../../packages/core/workspace-features/src/knowledge-query/query/request.ts)

## Evidence

Platform checks using decision-table, example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
