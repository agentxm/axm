---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/query/uses-one-text-and-filter-route.requirement.spec.md#one-query-route-accepts-text-and-filters"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# One query route accepts text and filters

## Statement

Knowledge concept discovery shall expose one query route with an optional expression plus typed filters and describe expression syntax, field assignment, JSON Pointer properties and supported filter fields through help with a Knowledge topic link.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/uses-one-text-and-filter-route`.

- [`cli/knowledge/concepts/query/matches-lexical-query`](<cli-knowledge-concepts-query-matches-lexical-query.requirement.spec-report.md>)

- [`cli/knowledge/concepts/query/combines-typed-filters`](<cli-knowledge-concepts-query-combines-typed-filters.requirement.spec-report.md>)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Memory checks using contract, example (per-change).

## Verification

- [Acceptance memory checks in query-is-the-discovery-route.test.ts](<../../apps/cli/src/root/knowledge/concepts/query-is-the-discovery-route.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/query/uses-one-text-and-filter-route.requirement.spec.md#one-query-route-accepts-text-and-filters>)
