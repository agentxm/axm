---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/refuses-changing-corpus.requirement.spec.md#discovery-refuses-an-unstable-source-view"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Discovery refuses an unstable source view

## Statement

When Knowledge source bytes continue changing during capture, AXM shall report a corpus-changing conflict instead of returning results from an inconsistent source view.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/refuses-changing-corpus`.

- `packages/core/workspace-features/src/knowledge-query/knowledge-capture.test.ts`

- [`packages/core/workspace-features/src/knowledge-query/knowledge-revision.test.ts`](<../../packages/core/workspace-features/src/knowledge-query/knowledge-revision.test.ts>)

- [`packages/core/workspace-features/src/knowledge-query/corpus/installed-corpus.ts`](<../../packages/core/workspace-features/src/knowledge-query/corpus/installed-corpus.ts>)

## Evidence

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

## Verification

- [Platform checks in refuses-changing-corpus.test.ts](<../../packages/core/workspace-features/src/knowledge-query/corpus/refuses-changing-corpus.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/refuses-changing-corpus.requirement.spec.md#discovery-refuses-an-unstable-source-view>)
