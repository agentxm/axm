---
type: requirement-spec
id: cli_knowledge_concepts_capabilities_publishes-discovery-capabilities
verification:
  - name: "Acceptance platform checks in publishes-discovery-capabilities.test.ts"
    source: ../../../../../../packages/core/workspace-features/src/knowledge-query/capabilities/publishes-discovery-capabilities.test.ts
  - name: "Additional process checks in knowledge.e2e.test.ts"
    source: ../../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts
---

# Discovery capabilities describe the supported query contract

## Statement

When reporting Knowledge discovery capabilities, AXM shall identify its query grammar, supported operations and fields, output contract, cursor validity, and output limits consistently with the discovery commands.

## Applies to

**Targets:** [Workspace Features](../../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../../axm.system.spec.md#machine-automation)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/capabilities/publishes-discovery-capabilities`.

- [`packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`](../../../../../../packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts)

- [`apps/cli/help/topics/knowledge.md`](../../../../../../apps/cli/help/topics/knowledge.md)
- Supersedes `cli/knowledge/concepts/status/publishes-discovery-capabilities`.

## Evidence

Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.

Platform checks using example (per-change).

Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
