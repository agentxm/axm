---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/query/rejects-invalid-filters.requirement.spec.md#invalid-query-filters-fail-validation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Invalid query filters fail validation

## Statement

When a Knowledge query contains an unknown field, malformed property pointer, unsupported operator, or empty filter value, AXM shall reject the query as a validation failure.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/rejects-invalid-filters`.

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- [`apps/cli/src/root/knowledge/concepts/query.ts`](<../../apps/cli/src/root/knowledge/concepts/query.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in rejects-invalid-filters.test.ts](<../../packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-filters.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/query/rejects-invalid-filters.requirement.spec.md#invalid-query-filters-fail-validation>)
