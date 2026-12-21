---
type: requirement-spec
id: cli_knowledge_concepts_get_rejects-changed-revision
verification:
  - name: "Acceptance platform checks in rejects-changed-revision.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/get/rejects-changed-revision.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Conditional retrieval detects source changes

## Statement

When a caller supplies a previously observed content revision for Knowledge retrieval, AXM shall return the concept only if its current source revision matches and otherwise report a revision conflict with the current revision.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/get/rejects-changed-revision`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
