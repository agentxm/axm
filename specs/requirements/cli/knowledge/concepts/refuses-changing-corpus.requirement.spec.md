---
type: requirement-spec
id: cli_knowledge_concepts_refuses-changing-corpus
verification:
  - name: "Platform checks in refuses-changing-corpus.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/corpus/refuses-changing-corpus.test.ts
---

# Discovery refuses an unstable source view

## Statement

When Knowledge source bytes continue changing during capture, AXM shall report a corpus-changing conflict instead of returning results from an inconsistent source view.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/refuses-changing-corpus`.

- `packages/core/workspace-features/src/knowledge-query/knowledge-capture.test.ts`

- [`packages/core/workspace-features/src/knowledge-query/knowledge-revision.test.ts`](../../../../../packages/core/workspace-features/src/knowledge-query/knowledge-revision.test.ts)

- [`packages/core/workspace-features/src/knowledge-query/corpus/installed-corpus.ts`](../../../../../packages/core/workspace-features/src/knowledge-query/corpus/installed-corpus.ts)

## Evidence

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
