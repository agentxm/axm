---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/new/creates-enabled-workspace-content.requirement.spec.md#creating-a-knowledge-bundle-records-editable-workspace-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creating a knowledge bundle records editable workspace content

## Statement

When a person creates a knowledge bundle, AXM shall create its manifest declaring the Open Knowledge Format and its bundle root, create a starter bundle index under that root, carry a supplied description into the manifest, and register the bundle as enabled workspace-authored content.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/new/creates-enabled-workspace-content`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/knowledge.ts`](<../../packages/core/workspace-features/src/authoring/create/scaffolds/knowledge.ts>)

## Evidence

Platform checks using example (per-change).

The manifest, the bundle index, and the declaration are all written by the creation use case over the workspace-state services; a real project directory observes each one.

## Verification

- [Platform checks in creates-enabled-workspace-content.test.ts](<../../packages/core/workspace-features/src/authoring/create/knowledge/creates-enabled-workspace-content.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/new/creates-enabled-workspace-content.requirement.spec.md#creating-a-knowledge-bundle-records-editable-workspace-content>)
