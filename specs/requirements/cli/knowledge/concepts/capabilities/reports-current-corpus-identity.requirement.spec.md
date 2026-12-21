---
type: requirement-spec
id: cli_knowledge_concepts_capabilities_reports-current-corpus-identity
verification:
  - name: "Acceptance platform checks in reports-current-corpus-identity.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/capabilities/reports-current-corpus-identity.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Capabilities identify a captured corpus and refuse unavailable sources

## Statement

When reporting Knowledge discovery capabilities, AXM shall return current counts and a fingerprint from a ready captured corpus without health or readiness fields, and shall refuse changing or unavailable source capture with the same actionable outcomes as the sibling discovery operations.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/capabilities/reports-current-corpus-identity`.

- [`packages/core/workspace-features/src/knowledge-query/corpus/corpus-capabilities.ts`](../../../../../../packages/core/workspace-features/src/knowledge-query/corpus/corpus-capabilities.ts)

- [`apps/cli/src/root/knowledge/json-output.test.ts`](../../../../../../apps/cli/src/root/knowledge/json-output.test.ts)
- Supersedes `cli/knowledge/concepts/status/reports-current-corpus-health`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
