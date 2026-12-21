---
type: requirement-spec
id: cli_knowledge_concepts_query_enumerates-selected-document-kinds
verification:
  - name: "Acceptance platform checks in enumerates-selected-document-kinds.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/index/enumerates-selected-document-kinds.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Enumeration selects ordinary current concepts by default

## Statement

When a Knowledge query has no text expression, AXM shall enumerate nondeprecated ordinary concepts in stable bundle and concept order unless the caller explicitly selects another document kind or lifecycle status.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/enumerates-selected-document-kinds`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
