---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/new/records-discovery-summary.requirement.spec.md#every-extension-type-records-an-optional-discovery-summary"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Every extension type records an optional discovery summary

## Statement

Every type-specific new command shall accept one optional --description listing and search summary and record it in the authored manifest. Skills shall also record it in SKILL.md frontmatter. Omission shall preserve each type's existing scaffold description or absence.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/new/records-discovery-summary`.

## Evidence

Platform checks using decision-table (per-change).

Production authoring reads and changes a native temporary workspace; file snapshots observe source preservation, declarations and realized outputs.

## Verification

- [Platform checks in records-discovery-summary.test.ts](<../../packages/core/workspace-features/src/authoring/create/records-discovery-summary.test.ts>)

---

[View source](<../../specs/requirements/cli/new/records-discovery-summary.requirement.spec.md#every-extension-type-records-an-optional-discovery-summary>)
