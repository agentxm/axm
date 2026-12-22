---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/existing-directory-uses-a-separate-envelope.requirement.spec.md#explicit-publication-preserves-an-existing-skill-directory-under-a-publisher-envelope"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explicit publication preserves an existing skill directory under a publisher envelope

## Statement

When a creator explicitly supplies an existing skill directory, a fully qualified skill identity, and an exact extension version, AXM shall publish the selected unchanged payload under a separate identity/version envelope without requiring an upstream AXM manifest, rewriting metadata, or claiming workspace authorship. Preview shall upload nothing; ordinary configured publication shall retain its authorship policy. The existing authorization, immutable-version, source-state, freshness, and settlement rules shall govern the publication, with source comparisons referring to original payload paths rather than generated envelope paths.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/existing-directory-uses-a-separate-envelope`.

## Evidence

Platform checks using example, contract (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in existing-directory-publication.test.ts](<../../packages/core/workspace-features/src/publishing/existing-directory-publication.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/existing-directory-uses-a-separate-envelope.requirement.spec.md#explicit-publication-preserves-an-existing-skill-directory-under-a-publisher-envelope>)
