---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/related/enforces-published-depth-bounds.requirement.spec.md#related-traversal-validates-its-depth-limit"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Related traversal validates its depth limit

## Statement

When a caller selects a Knowledge relationship traversal depth, AXM shall accept only whole-number depths from one through three.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/related/enforces-published-depth-bounds`.

- [`packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`](<../../packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts>)

- [`apps/cli/src/root/knowledge/concepts/related.ts`](<../../apps/cli/src/root/knowledge/concepts/related.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in enforces-published-depth-bounds.test.ts](<../../packages/core/workspace-features/src/knowledge-query/graph/enforces-published-depth-bounds.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/related/enforces-published-depth-bounds.requirement.spec.md#related-traversal-validates-its-depth-limit>)
