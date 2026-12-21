---
type: requirement-spec
id: cli_knowledge_concepts_query_matches-lexical-query
verification:
  - name: "Acceptance platform checks in matches-lexical-query.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/index/matches-lexical-query.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Search matches the requested lexical expression

## Statement

When searching installed Knowledge, AXM shall match all normalized whole-token terms across searchable fields, contiguous phrases within one field, and exact literals within one field.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/matches-lexical-query`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)
- Supersedes `cli/knowledge/concepts/search/matches-lexical-query`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
