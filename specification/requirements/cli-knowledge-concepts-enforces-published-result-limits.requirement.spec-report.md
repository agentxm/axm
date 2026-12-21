---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/enforces-published-result-limits.requirement.spec.md#query-and-search-accept-the-published-result-limits"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Query and search accept the published result limits

## Statement

When a Knowledge query or search selects a result limit, AXM shall accept only whole-number limits from 1 through 100 and return no more than that many concepts on a page.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/enforces-published-result-limits`.

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- [`packages/core/workspace-features/src/knowledge-query/query/request.ts`](<../../packages/core/workspace-features/src/knowledge-query/query/request.ts>)

## Evidence

Platform checks using decision-table, example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Platform checks in enforces-published-result-limits.test.ts](<../../packages/core/workspace-features/src/knowledge-query/query/enforces-published-result-limits.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/enforces-published-result-limits.requirement.spec.md#query-and-search-accept-the-published-result-limits>)
