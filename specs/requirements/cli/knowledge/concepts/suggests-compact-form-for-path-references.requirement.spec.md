---
type: requirement-spec
id: cli_knowledge_concepts_suggests-compact-form-for-path-references
verification:
  - name: "Platform checks in suggests-compact-form-for-path-references.test.ts"
    source: ../../../../../packages/core/workspace-features/src/knowledge-query/index/suggests-compact-form-for-path-references.test.ts
---

# A path-style reference to an installed concept suggests its compact form

## Statement

When a concept reference writes its concept ID as a path after the bundle identity and that concept is installed, AXM shall still report not found and shall suggest the same identity in its compact # form.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/suggests-compact-form-for-path-references`.

- [`apps/cli/src/root/knowledge/concepts/resolve.ts`](../../../../../apps/cli/src/root/knowledge/concepts/resolve.ts)

## Evidence

Platform checks using example (per-change).

Production Knowledge resolution discovers and reads authored documents from a native temporary workspace; the suggestion depends on the installed corpus, not on the reference's syntax alone.
