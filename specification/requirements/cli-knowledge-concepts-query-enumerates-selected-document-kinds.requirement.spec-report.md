---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/query/enumerates-selected-document-kinds.requirement.spec.md#enumeration-selects-ordinary-current-concepts-by-default"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Enumeration selects ordinary current concepts by default

## Statement

When a Knowledge query has no text expression, AXM shall enumerate nondeprecated ordinary concepts in stable bundle and concept order unless the caller explicitly selects another document kind or lifecycle status.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/query/enumerates-selected-document-kinds`.

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Acceptance platform checks in enumerates-selected-document-kinds.test.ts](<../../packages/core/workspace-features/src/knowledge-query/index/enumerates-selected-document-kinds.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/query/enumerates-selected-document-kinds.requirement.spec.md#enumeration-selects-ordinary-current-concepts-by-default>)
