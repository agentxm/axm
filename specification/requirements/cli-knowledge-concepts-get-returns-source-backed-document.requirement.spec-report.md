---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/get/returns-source-backed-document.requirement.spec.md#get-preserves-source-content-and-revision-identity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Get preserves source content and revision identity

## Statement

When retrieving an installed Knowledge concept, AXM shall return its display title, complete frontmatter, and body with source-backed bundle, content, and projection revision identity, including the exact source document when raw output is requested.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/get/returns-source-backed-document`.

- [`apps/cli/help/topics/knowledge.md`](<../../apps/cli/help/topics/knowledge.md>)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

- `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`

- [`knowledge/inspection/titles-prefer-frontmatter`](<knowledge-inspection-titles-prefer-frontmatter.requirement.spec-report.md>)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Acceptance platform checks in returns-source-backed-document.test.ts](<../../packages/core/workspace-features/src/knowledge-query/get/returns-source-backed-document.test.ts>)
- [Additional process checks in knowledge.e2e.test.ts](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/get/returns-source-backed-document.requirement.spec.md#get-preserves-source-content-and-revision-identity>)
