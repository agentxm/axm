---
type: requirement-spec
id: cli_knowledge_concepts_cursors-bind-query-and-corpus
verification:
  - name: "Acceptance platform checks in cursors-bind-query-and-corpus.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/index/cursors-bind-query-and-corpus.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Continuation cursors preserve query and corpus identity

## Statement

When continuing a Knowledge query, AXM shall return the next page without repeating prior concepts only while the cursor is well formed, no more than twenty-four hours old, and bound to the same query and selected corpus, otherwise requiring the caller to restart.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/cursors-bind-query-and-corpus`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../apps/cli/help/topics/knowledge.md)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
