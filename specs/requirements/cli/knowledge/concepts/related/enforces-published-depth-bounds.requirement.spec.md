---
type: requirement-spec
id: cli_knowledge_concepts_related_enforces-published-depth-bounds
verification:
  - name: "Memory checks in enforces-published-depth-bounds.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/graph/enforces-published-depth-bounds.test.ts
---

# Related traversal validates its depth limit

## Statement

When a caller selects a Knowledge relationship traversal depth, AXM shall accept only whole-number depths from one through three.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/related/enforces-published-depth-bounds`.

- [`packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`](../../../../../../packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts)

- [`apps/cli/src/root/knowledge/concepts/related.ts`](../../../../../../apps/cli/src/root/knowledge/concepts/related.ts)

## Evidence

Memory checks using example (per-change).
