---
type: requirement-spec
id: cli_knowledge_concepts_resolve_requires-explicit-fuzzy-resolution
verification:
  - name: "Acceptance platform checks in requires-explicit-fuzzy-resolution.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/graph/requires-explicit-fuzzy-resolution.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Fuzzy resolution requires opt-in and exposes ambiguity

## Statement

When resolving text that is not an exact Knowledge reference, AXM shall require explicit fuzzy resolution and return at most ten deterministic candidates without choosing among ambiguous matches.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/resolve/requires-explicit-fuzzy-resolution`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)

- [`packages/core/workspace-features/src/knowledge-query/knowledge-graph.ts`](../../../../../../packages/core/workspace-features/src/knowledge-query/knowledge-graph.ts)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
