---
type: requirement-spec
id: cli_knowledge_concepts_reports-unavailable-exact-references
verification:
  - name: "Platform checks in reports-unavailable-exact-references.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/index/reports-unavailable-exact-references.test.ts
---

# Exact retrieval does not substitute another concept

## Statement

When an exact Knowledge reference is absent from the selected corpus, AXM shall report not found without substituting a similarly named concept.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/reports-unavailable-exact-references`.

- [`apps/cli/src/root/knowledge/concepts/get.ts`](../../../../../apps/cli/src/root/knowledge/concepts/get.ts)

- [`apps/cli/src/root/knowledge/concepts/resolve.ts`](../../../../../apps/cli/src/root/knowledge/concepts/resolve.ts)

- [`apps/cli/src/root/knowledge/concepts/related.ts`](../../../../../apps/cli/src/root/knowledge/concepts/related.ts)

## Evidence

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
