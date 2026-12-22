---
type: requirement-spec
id: cli_publish_existing-directory-uses-a-separate-envelope
verification:
  - name: "Platform checks in existing-directory-publication.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/existing-directory-publication.test.ts
---

# Explicit publication preserves an existing skill directory under a publisher envelope

## Statement

When a creator explicitly supplies an existing skill directory, a fully qualified skill identity, and an exact extension version, AXM shall publish the selected unchanged payload under a separate identity/version envelope without requiring an upstream AXM manifest, rewriting metadata, or claiming workspace authorship. Preview shall upload nothing; ordinary configured publication shall retain its authorship policy. The existing authorization, immutable-version, source-state, freshness, and settlement rules shall govern the publication, with source comparisons referring to original payload paths rather than generated envelope paths.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/existing-directory-uses-a-separate-envelope`.

## Evidence

Platform checks using example, contract (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
