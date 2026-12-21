---
type: requirement-spec
id: cli_knowledge_concepts_query_uses-one-text-and-filter-route
verification:
  - name: "Acceptance memory checks in query-is-the-discovery-route.test.ts"
    source: ../../../../../../apps/cli/src/root/knowledge/concepts/query-is-the-discovery-route.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# One query route accepts text and filters

## Statement

Knowledge concept discovery shall expose one query route with an optional expression plus typed filters and describe expression syntax, field assignment, JSON Pointer properties and supported filter fields through help with a Knowledge topic link.

## Applies to

**Targets:** [AXM CLI](../../../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/uses-one-text-and-filter-route`.

- [`cli/knowledge/concepts/query/matches-lexical-query`](matches-lexical-query.requirement.spec.md)

- [`cli/knowledge/concepts/query/combines-typed-filters`](combines-typed-filters.requirement.spec.md)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Memory checks using contract, example (per-change).
