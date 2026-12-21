---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/query/enforces-published-query-bounds.requirement.spec.md#query-passage-bounds-follow-the-published-discovery-limits"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Query passage bounds follow the published discovery limits

## Statement

When a Knowledge query selects passage bounds, AXM shall accept only whole-number passage limits from 0 through 10 and passage lengths from 1 through 2000.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/enforces-published-query-bounds`.

- [`packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`](<../../packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts>)

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in enforces-published-query-bounds.test.ts](<../../packages/core/workspace-features/src/knowledge-query/query/enforces-published-query-bounds.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/query/enforces-published-query-bounds.requirement.spec.md#query-passage-bounds-follow-the-published-discovery-limits>)
