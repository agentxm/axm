---
type: requirement-spec
id: cli_knowledge_concepts_query_rejects-invalid-query
verification:
  - name: "Acceptance memory checks in rejects-invalid-query.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-query.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Invalid search expressions fail validation

## Statement

When a Knowledge search expression is empty, has no searchable tokens, or contains an invalid phrase or literal, AXM shall reject it as a validation failure.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/rejects-invalid-query`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)
- Supersedes `cli/knowledge/concepts/search/rejects-invalid-query`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Memory checks using example (per-change).
