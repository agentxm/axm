---
type: requirement-spec
id: cli_knowledge_concepts_reads-only-enabled-selected-corpus
verification:
  - name: "Acceptance platform checks in reads-only-enabled-selected-corpus.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/corpus/reads-only-enabled-selected-corpus.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Discovery reads only enabled bundles in the selected workspace

## Statement

When discovering Knowledge, AXM shall read the enabled bundles in the selected workspace regardless of instruction-entry visibility and reflect current source content without changing workspace state.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/reads-only-enabled-selected-corpus`.

- [`apps/cli/help/topics/knowledge.md`](../../../../../apps/cli/help/topics/knowledge.md)

- [`packages/core/workspace-kernel/src/projection/knowledge/installed-bundles.ts`](../../../../../packages/core/workspace-kernel/src/projection/knowledge/installed-bundles.ts)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example, decision-table (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.

This evidence observes the selection rule in a project workspace only. Which workspace a scope argument routes to, and that the unselected scope is neither read into the corpus nor written, are not observed here. To close this gap, a user-scope Knowledge discovery example exists in apps/cli-e2e/src/knowledge.e2e.test.ts, or cli/installed-state-stays-in-selected-scope is revised to name Knowledge discovery reads.
