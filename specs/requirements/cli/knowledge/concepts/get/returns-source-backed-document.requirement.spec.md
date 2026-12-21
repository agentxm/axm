---
type: requirement-spec
id: cli_knowledge_concepts_get_returns-source-backed-document
verification:
  - name: "Acceptance platform checks in returns-source-backed-document.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/get/returns-source-backed-document.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Get preserves source content and revision identity

## Statement

When retrieving an installed Knowledge concept, AXM shall return its display title, complete frontmatter, and body with source-backed bundle, content, and projection revision identity, including the exact source document when raw output is requested.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/get/returns-source-backed-document`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

- [`knowledge/inspection/titles-prefer-frontmatter`](../../../../knowledge/inspection/titles-prefer-frontmatter.requirement.spec.md)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
